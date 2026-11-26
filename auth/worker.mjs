const githubHeaders={Accept:"application/vnd.github+json","User-Agent":"Fretbook"};

export default {
  async fetch(request,env) {
    const pages=new URL(env.PAGES_URL);
    const origin=pages.origin;
    const headers={
      "Access-Control-Allow-Origin":origin,
      "Access-Control-Allow-Methods":"POST, OPTIONS",
      "Access-Control-Allow-Headers":"Content-Type",
      "Cache-Control":"no-store",
      "Content-Type":"application/json",
      Vary:"Origin"
    };
    const response=(status,data)=>new Response(JSON.stringify(data),{status,headers});
    if (new URL(request.url).pathname!=="/exchange") return response(404,{error:"Unknown endpoint."});
    if (request.headers.get("Origin")!==origin) return response(403,{error:"Invalid site origin."});
    if (request.method==="OPTIONS") return new Response(null,{status:204,headers});
    if (request.method!=="POST") return response(405,{error:"Use POST."});
    if (!env.GITHUB_APP_CLIENT_ID || !env.GITHUB_APP_CLIENT_SECRET) {
      return response(503,{error:"GitHub sign-in is not configured yet."});
    }
    const raw=await request.text();
    if (raw.length>4096) return response(413,{error:"Request too large."});
    let code,verifier;
    try { ({code,verifier}=JSON.parse(raw)); }
    catch { return response(400,{error:"Invalid sign-in request."}); }
    if (typeof code!=="string" || !/^[a-zA-Z0-9_-]{1,256}$/.test(code) ||
        typeof verifier!=="string" || !/^[a-zA-Z0-9._~-]{43,128}$/.test(verifier)) {
      return response(400,{error:"Invalid sign-in code."});
    }
    try {
      const tokenResponse=await fetch("https://github.com/login/oauth/access_token",{
        method:"POST",headers:{Accept:"application/json"},
        body:new URLSearchParams({client_id:env.GITHUB_APP_CLIENT_ID,client_secret:env.GITHUB_APP_CLIENT_SECRET,
          code,code_verifier:verifier,redirect_uri:pages.href})
      });
      const token=await tokenResponse.json();
      if (!tokenResponse.ok || !token.access_token) return response(401,{error:"GitHub sign-in expired or was declined. Try again."});
      const options={headers:{...githubHeaders,Authorization:"Bearer "+token.access_token}};
      const [profile,repo]=await Promise.all([
        fetch("https://api.github.com/user",options),
        fetch("https://api.github.com/repos/"+env.GITHUB_REPOSITORY,options)
      ]);
      if (!profile.ok || !repo.ok) return response(403,{error:"This account cannot edit the songbook."});
      const [user,repository]=await Promise.all([profile.json(),repo.json()]);
      if (repository.permissions?.push!==true) {
        return response(403,{error:"Only repository collaborators with write access can edit this songbook."});
      }
      return response(200,{token:token.access_token,login:user.login});
    } catch {
      return response(502,{error:"GitHub could not complete sign-in. Try again."});
    }
  }
};
