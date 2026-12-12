import { createClient } from "npm:@supabase/supabase-js@2";
import { Signer } from "npm:@mancho.devs/authorizer";

// Starts a Finik payment for the "Calemday + SuperTable" plan from the Calemday account page.
// Same Finik merchant and secrets as SuperTable (FINIK_API_KEY, FINIK_PRIVATE_KEY, FINIK_ACCOUNT_ID).
const cors = {"Access-Control-Allow-Origin":"https://calem.supertable.day","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
function reply(status:number, data:object) {
  return Response.json(data,{status,headers:cors});
}
Deno.serve(async req => {
  if (req.method==="OPTIONS") return new Response(null,{headers:cors});
  if (req.method!=="POST") return reply(405,{error:"METHOD"});
  try {
    const url=Deno.env.get("SUPABASE_URL")!;
    const db=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply(401,{error:"AUTH_REQUIRED"});
    const {data:{user},error}=await db.auth.getUser(token);
    if (error || !user) return reply(401,{error:"AUTH_REQUIRED"});
    const {months,lang}=await req.json();
    if (![0,1,12,24,36].includes(months)) return reply(400,{error:"PLAN"});
    const apiKey=Deno.env.get("FINIK_API_KEY");
    const privateKey=Deno.env.get("FINIK_PRIVATE_KEY") || Deno.env.get("FINIK_PRIVATE_PEM");
    const accountId=Deno.env.get("FINIK_ACCOUNT_ID");
    if (!apiKey || !privateKey || !accountId) throw Error("CONFIG");
    const {data:order,error:orderError}=await db.rpc("calemday_finik_order",{p_owner:user.id,p_months:months});
    if (orderError?.message==="TEST_ONLY") return reply(403,{error:"TEST_ONLY"});
    if (orderError?.message==="NO_ACCOUNT") return reply(409,{error:"NO_ACCOUNT"});
    if (orderError?.message==="RATE_LIMIT") return reply(429,{error:"RATE_LIMIT"});
    if (orderError) throw Error("ORDER");
    const endpoint=new URL("https://api.acquiring.averspay.kg/v1/payment");
    const body={Amount:order.amount,CardType:"FINIK_QR",PaymentId:order.id,RedirectUrl:"https://calem.supertable.day/#paid",Lang:["ru","ky"].includes(lang)?lang:"en",
      Data:{accountId,name_en:"Calemday",description:months===0?"Calemday + SuperTable · 7 days":"Calemday + SuperTable · "+months+" mo.",webhookUrl:url+"/functions/v1/calemday-webhook"}};
    const headers={"x-api-key":apiKey,"x-api-timestamp":String(Date.now())};
    const signature=await new Signer({httpMethod:"POST",path:endpoint.pathname,headers:{Host:endpoint.host,...headers},body,queryStringParameters:undefined}).sign(privateKey.replaceAll("\\n","\n"));
    const response=await fetch(endpoint,{method:"POST",headers:{...headers,signature,"content-type":"application/json"},body:JSON.stringify(body),redirect:"manual"});
    const location=response.headers.get("location");
    if (response.status!==302 || !location || new URL(location).protocol!=="https:") throw Error("GATEWAY");
    return reply(200,{url:location});
  } catch { return reply(503,{error:"FINIK_UNAVAILABLE"}); }
});
