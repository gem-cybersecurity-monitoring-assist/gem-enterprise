import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { JSDOM } from "jsdom";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { NextRequest } from "next/server";
import { PGlite } from "../../../gem-today-release/sql-test/package/dist/index.js";
const state = vi.hoisted(() => ({ db: null as any }));
vi.mock("@/lib/db", () => {
  const sql = (parts: TemplateStringsArray, values: unknown[]) => parts.reduce((s,p,i) => s+(i?"$"+i:"")+p,"");
  return {db: {
    $queryRaw: async (parts: TemplateStringsArray, ...values: unknown[]) => (await state.db.query(sql(parts,values),values)).rows,
    $executeRaw: async (parts: TemplateStringsArray, ...values: unknown[]) => (await state.db.query(sql(parts,values),values)).affectedRows,
  }};
});
vi.mock("@/lib/api/rate-limit", () => ({rateLimit: async () => ({ok:true}),rateLimitedResponse: vi.fn()}));
import { POST as subscribe } from "@/app/api/newsletter/topics/route";
import { POST as signupCatalog } from "@/app/api/newsletter/topics/catalog/route";
import { GET as confirmView, POST as confirmSubmit } from "@/app/api/newsletter/topics/confirm/route";
import { GET as unsubscribeView, POST as unsubscribeSubmit } from "@/app/api/newsletter/topics/unsubscribe/route";
import { issueTopicUnsubscribeUrl, hasActiveLocalTopicConsent } from "@/lib/newsletter/topic-preferences";
const nativeFetch = fetch;
afterEach(() => {vi.unstubAllEnvs();vi.unstubAllGlobals()});
describe("GEM Today consent: loopback HTTP plus local PostgreSQL", () => {
 it("confirms one topic only after explicit action, records opt-out, and blocks reconfirmation", async () => {
  const db=new PGlite();
  state.db=db;
  const server=createServer(async(req,res)=>{
   try{
    const method=req.method || "GET";
    const url=new URL(req.url || "/",origin);
    const handlers = {
     '/api/newsletter/topics': { POST: subscribe },
     '/api/newsletter/topics/catalog': { POST: signupCatalog },
     '/api/newsletter/topics/confirm': { GET: confirmView, POST: confirmSubmit },
     '/api/newsletter/topics/unsubscribe': { GET: unsubscribeView, POST: unsubscribeSubmit },
    } as Record<string,Record<string,(r: NextRequest)=>Response|Promise<Response>>>;
    const f=handlers[url.pathname]?.[method];
    if (!f){res.writeHead(404).end();return}
    let body="";
    if(method==="POST") for await(const buf of req) body+=buf.toString("utf8");
    const headers = new Headers();
    for(const [key,value] of Object.entries(req.headers)) if (typeof value==="string") headers.set(key,value);
    const response=await f(new NextRequest(url,{method,headers,...(body?{body}:{})}));
    res.writeHead(response.status,Object.fromEntries(response.headers.entries()));
    res.end(Buffer.from(await response.arrayBuffer()));
   }catch(e){res.writeHead(500).end(e instanceof Error?e.message:"Local harness error")}
  });
  let origin = "";
  const fakeMail: { text: string; to: string[]; from: string }[]=[];
  let dom: JSDOM | undefined;
  let teardownUI: (() => void) | undefined;
  try {
   await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE TABLE newsletter_subscribers(email text PRIMARY KEY,status text NOT NULL)");
   for (const id of ["20261218000100_newsletter_topics","20261218000200_newsletter_topic_opt_out","20261218000300_newsletter_topic_confirmation_budget","20261218000400_catalog_source"])
    await db.exec(await readFile(`prisma/migrations/${id}/migration.sql`,"utf8"));
   await new Promise<void>((ok,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",ok)});
   origin="http://127.0.0.1:"+(server.address() as {port:number}).port;
   vi.stubEnv("NEXT_PUBLIC_APP_URL",origin);
   vi.stubEnv("GEM_TODAY_TOPIC_SIGNUP_ENABLED","");
   vi.stubEnv("GEM_TODAY_TOPIC_UNSUBSCRIBE_ENABLED","1");
   vi.stubEnv("GEM_TODAY_GENERAL_OPEN_TOPICS","business-security,navigator");
   vi.stubEnv("GEM_TODAY_CONFIRMATION_RESEND_API_KEY","fake-harness-key");
   vi.stubEnv("NEWSLETTER_PRIVACY_SALT","synthetic-test-value-only-never-use");
   vi.stubGlobal("fetch", async(url: string, init?: RequestInit) => {
    if(url!=="https://api.resend.com/emails") throw new Error("Outbound traffic disabled in harness");
    fakeMail.push(JSON.parse(String(init?.body)));
    return Response.json({id:"fake-only-"+fakeMail.length});
   });
   const email="test-recipient@example.invalid";
   const signup = () => nativeFetch(origin+"/api/newsletter/topics",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,consent:true,topics:["navigator"]})});
   const get= (u:string) => nativeFetch(u,{redirect:"manual"});
   const post=(u:string,values:Record<string,string>) => nativeFetch(u,{method:"POST",body:new URLSearchParams(values),redirect:"manual"});
   const extract=(text:string) => text.match(/http:\/\/127\.0\.0\.1:\d+\/api\/newsletter\/topics\/confirm\?token=[\w-]+/)![0];
   const rowCount=async (table:string) => (await db.query<{count:number}>(`SELECT count(*)::int AS count FROM ${table}`)).rows[0].count;
   expect((await signup()).status).toBe(404);
   expect(fakeMail).toHaveLength(0);
   vi.stubEnv("GEM_TODAY_TOPIC_SIGNUP_ENABLED","1");
   dom=new JSDOM("<!doctype html><html><body></body></html>",{url:origin+"/newsletter"});
   const window=dom.window;
   vi.stubGlobal("window",window);
   vi.stubGlobal("self",window);
   vi.stubGlobal("document",window.document);
   vi.stubGlobal("navigator",window.navigator);
   vi.stubGlobal("React",React);
   vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
   const { render, fireEvent, within, waitFor, cleanup }=await import("@testing-library/react");
   teardownUI=cleanup;
   const {default: SignupForm}=await import("@/app/newsletter/catalog/TopicSignupForm");
   const providerCapture=globalThis.fetch;
   vi.stubGlobal("fetch", async(input: string,init?:RequestInit)=>{
     if(input.startsWith("/"))return nativeFetch(origin+input,init);
     return providerCapture(input,init);
   });
   const rendered=render(React.createElement(SignupForm,{topicsEnabled:true,offeredTopics:["navigator","business-security"]}));
   const ui=within(rendered.container);
   const submit=ui.getByRole("button",{name:"Request subscription"}) as HTMLButtonElement;
   expect(submit.disabled).toBe(true);
   expect(rendered.container.querySelectorAll('input[name="newsletter-topic"]')).toHaveLength(2);
   expect(rendered.container.querySelectorAll('input[name="newsletter-topic"]:checked')).toHaveLength(0);
   fireEvent.change(ui.getByLabelText("Email address"),{target:{value:email}});
   fireEvent.click(ui.getByRole("checkbox",{name:"Navigator"}));
   expect(submit.disabled).toBe(true);
   fireEvent.click(ui.getByRole("checkbox",{name:/I agree to receive GEM Today emails only/}));
   expect(submit.disabled).toBe(false);
   fireEvent.click(submit);
   await waitFor(()=>expect(ui.getByRole("status").textContent).toMatch(/Check your inbox/));
   expect(fakeMail).toHaveLength(1);

   expect((await signup()).status).toBe(200);
   expect(fakeMail).toHaveLength(1);
   expect(fakeMail[0]).toMatchObject({to:[email],from:"GEM Today <updates@news.gemcybersecurityassist.com>"});
   expect(fakeMail[0].text).toContain("- Navigator");
   expect(fakeMail[0].text).not.toContain("- Financial Shield");
   expect(await rowCount("newsletter_topic_confirmations")).toBe(1);
   expect(await rowCount("newsletter_topic_grants")).toBe(0);
   const clickGeneratedForm=async(html:string,base:string)=>{
     const page=new JSDOM(html,{url:base}); const f=page.window.document.querySelector("form")!;
     const button=f.querySelector('button[type="submit"]') as HTMLButtonElement;
     try{
       let posted:Promise<Response>|undefined;
       f.addEventListener("submit",(event)=>{
         event.preventDefault();
         const data=new page.window.FormData(f,(event as SubmitEvent).submitter);
         posted=post(new URL(f.getAttribute("action")!,base).href,Object.fromEntries(data.entries()) as Record<string,string>);
       });
       button.click();
       expect(posted).toBeDefined();
       return await posted!;
     }finally{page.window.close()}
   };
   const confirmation=extract(fakeMail[0].text);
   const confirmToken=new URL(confirmation).searchParams.get("token")!;
   const view=await get(confirmation);
   expect(view.status).toBe(200);
   const confirmationHTML=await view.text();
   expect(confirmationHTML).toContain("Confirm selected topics");
   expect(await rowCount("newsletter_topic_grants")).toBe(0);
   const action=await clickGeneratedForm(confirmationHTML,confirmation);
   expect(action.status).toBe(303);
   expect(action.headers.get("location")).toContain("topic_confirmation=recorded");
   expect(await hasActiveLocalTopicConsent(email,"navigator")).toBe(true);
   expect(await hasActiveLocalTopicConsent(email,"financial-shield")).toBe(false);
   expect((await post(origin+"/api/newsletter/topics/confirm",{token:confirmToken})).headers.get("location")).toContain("topic_confirmation=invalid");
   const link=(await issueTopicUnsubscribeUrl(email,"navigator"))!;
   const preferenceView=await get(link);
   expect(preferenceView.status).toBe(200);
   const preferenceHTML=await preferenceView.text();
   expect(await hasActiveLocalTopicConsent(email,"navigator")).toBe(true);
   expect((await clickGeneratedForm(preferenceHTML,link)).status).toBe(200);
   expect((await post(link,{"List-Unsubscribe":"One-Click"})).status).toBe(204);
   expect(await hasActiveLocalTopicConsent(email,"navigator")).toBe(false);
   expect(await rowCount("newsletter_topic_suppressions")).toBe(1);
   expect((await signup()).status).toBe(200);
   expect(fakeMail).toHaveLength(1);
   await db.exec("UPDATE newsletter_topic_confirmation_attempts SET attempted_at=clock_timestamp()-interval '61 min'");
   expect((await signup()).status).toBe(200);
   expect(fakeMail).toHaveLength(2);
   const repeatToken=new URL(extract(fakeMail[1].text)).searchParams.get("token")!;
   expect((await post(origin+"/api/newsletter/topics/confirm",{token:repeatToken})).status).toBe(303);
   expect(await hasActiveLocalTopicConsent(email,"navigator")).toBe(false);
   expect(await rowCount("newsletter_topic_suppressions")).toBe(1);
   vi.stubEnv("GEM_CATALOG_NEWSLETTER_ENABLED","1");
   vi.stubEnv("GEM_CATALOG_NEWSLETTER_EXCLUSIVE","1");
   rendered.unmount();
   const {default: CatalogPage}=await import("@/app/newsletter/catalog/page");
   const catalogPage=await CatalogPage({searchParams:Promise.resolve({from:"gem-demo"})});
   const catalog=render(catalogPage);
   const cat=within(catalog.container);
   expect(cat.getByRole("heading",{name:/Catch supplier CSV errors/})).toBeTruthy();
   expect(catalog.container.querySelectorAll('input[type="checkbox"]')).toHaveLength(1);
   const catalogButton=cat.getByRole("button",{name:"Request subscription"}) as HTMLButtonElement;
   fireEvent.change(cat.getByLabelText("Email address"),{target:{value:"catalog-ui@example.invalid"}});
   expect(catalogButton.disabled).toBe(true);
   fireEvent.click(cat.getByRole("checkbox",{name:/I agree to receive Catalog Preflight emails from GEM/}));
   expect(catalogButton.disabled).toBe(false);
   fireEvent.click(catalogButton);
   await waitFor(()=>expect(cat.getByRole("status").textContent).toMatch(/Check your inbox/));
   expect(fakeMail).toHaveLength(3);
   expect(fakeMail[2].text).toContain("- Catalog Preflight");
   expect(fakeMail[2].text).not.toContain("- Navigator");
   const catConfirm=extract(fakeMail[2].text);
   expect(await hasActiveLocalTopicConsent("catalog-ui@example.invalid","catalog-preflight")).toBe(false);
   const catResponse=await clickGeneratedForm(await (await get(catConfirm)).text(),catConfirm);
   expect(catResponse.headers.get("location")).toContain("/newsletter/catalog?topic_confirmation=recorded");
   const result=await db.query("SELECT topic, catalog_source FROM newsletter_topic_grants WHERE email = $1",["catalog-ui@example.invalid"]);
   expect(result.rows).toEqual([{topic:"catalog-preflight",catalog_source:"gem-demo"}]);
   const catLeave=(await issueTopicUnsubscribeUrl("catalog-ui@example.invalid","catalog-preflight"))!;
   expect((await clickGeneratedForm(await (await get(catLeave)).text(),catLeave)).status).toBe(200);
   expect(await hasActiveLocalTopicConsent("catalog-ui@example.invalid","catalog-preflight")).toBe(false);
  }finally{
   teardownUI?.(); dom?.window.close();
   if(server.listening){server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()))}
   await db.close();
  }
 },15000);
});
