const clientId=import.meta.env.VITE_GITHUB_APP_CLIENT_ID;
const exchangeUrl=import.meta.env.VITE_GITHUB_AUTH_URL;
const stateKey="fretbook-github-oauth";
const base64Url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
const nonce=()=>base64Url(crypto.getRandomValues(new Uint8Array(32)));
export const oauthConfigured=Boolean(clientId && exchangeUrl);

export async function startGitHubLogin() {
  const state=nonce();
  const verifier=nonce();
  const redirect=new URL(".",location.href).href;
  const challenge=base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
  sessionStorage.setItem(stateKey,JSON.stringify({state,verifier,time:Date.now(),hash:location.hash}));
  const url=new URL("https://github.com/login/oauth/authorize");
  url.search=new URLSearchParams({client_id:clientId,redirect_uri:redirect,state,code_challenge:challenge,code_challenge_method:"S256"});
  location.assign(url);
}

export async function finishGitHubLogin() {
  const url=new URL(location.href);
  if (!url.searchParams.has("code") && !url.searchParams.has("error")) return null;
  const code=url.searchParams.get("code");
  const state=url.searchParams.get("state");
  const failed=url.searchParams.has("error");
  const stored=JSON.parse(sessionStorage.getItem(stateKey) || "null");
  sessionStorage.removeItem(stateKey);
  ["code","state","error","error_description","error_uri"].forEach(key=>url.searchParams.delete(key));
  if (stored && state===stored.state) url.hash=stored.hash;
  history.replaceState(null,"",url);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  if (failed) throw new Error("GitHub sign-in was declined.");
  if (!stored || !code || stored.state!==state || Date.now()-stored.time>600000) {
    throw new Error("GitHub sign-in expired. Try again.");
  }
  const res=await fetch(exchangeUrl,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({code,verifier:stored.verifier})});
  const result=await res.json();
  if (!res.ok) throw new Error(result.error || "GitHub sign-in failed.");
  return result;
}
