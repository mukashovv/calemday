import { createClient } from "npm:@supabase/supabase-js@2";
import { Signer } from "npm:@mancho.devs/authorizer";

// Finik confirms Calemday payments here; settles the SuperTable order and switches on the Calemday bundle.

// Production verification key published in Finik's Web SDK reference.
const publicKey=`-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAuF/PUmhMPPidcMxhZBPb
BSGJoSphmCI+h6ru8fG8guAlcPMVlhs+ThTjw2LHABvciwtpj51ebJ4EqhlySPyT
hqSfXI6Jp5dPGJNDguxfocohaz98wvT+WAF86DEglZ8dEsfoumojFUy5sTOBdHEu
g94B4BbrJvjmBa1YIx9Azse4HFlWhzZoYPgyQpArhokeHOHIN2QFzJqeriANO+wV
aUMta2AhRVZHbfyJ36XPhGO6A5FYQWgjzkI65cxZs5LaNFmRx6pjnhjIeVKKgF99
4OoYCzhuR9QmWkPl7tL4Kd68qa/xHLz0Psnuhm0CStWOYUu3J7ZpzRK8GoEXRcr8
tQIDAQAB
-----END PUBLIC KEY-----`;
Deno.serve(async req => {
  if (req.method!=="POST") return new Response(null,{status:405});
  const signature=req.headers.get("signature");
  if (!signature) return new Response(null,{status:401});
  const url=Deno.env.get("SUPABASE_URL")!;
  try {
    const body=await req.json();
    const headers:Record<string,string>={Host:new URL(url).host};
    for (const [key,value] of req.headers) if (key.startsWith("x-api-")) headers[key]=value;
    const valid=await new Signer({body,httpMethod:"POST",path:"/functions/v1/calemday-webhook",headers,queryStringParameters:undefined}).verify(publicKey,signature);
    if (!valid) return new Response(null,{status:401});
    if (String(body.status).toLowerCase()!=="succeeded") return new Response("OK");
    const transaction=body.transactionId || body.id;
    if (!body.fields?.paymentId || typeof transaction!=="string" || !(Number(body.amount)>0) ||
        (body.data?.accountId && body.data.accountId!==Deno.env.get("FINIK_ACCOUNT_ID")) ||
        (body.currency && body.currency!=="KGS")) return new Response(null,{status:400});
    const db=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const {error}=await db.rpc("calemday_finik_settle",{p_order:body.fields.paymentId,p_amount:body.amount,p_transaction:transaction});
    return new Response(error?null:"OK",{status:error?409:200});
  } catch { return new Response(null,{status:400}); }
});
