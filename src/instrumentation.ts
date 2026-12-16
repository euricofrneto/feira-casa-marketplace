export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Docker containers (esp. on Swarm overlay networks) often can't route
    // IPv6 at all, but Node's DNS resolver may still return an AAAA record
    // first and wait for it to time out before falling back to IPv4 — this
    // surfaces as an intermittent "fetch failed" on calls to Supabase.
    // Setting this at the dns module level (not just via the NODE_OPTIONS
    // flag) makes it apply to every code path, including undici's fetch.
    const dns = await import('dns');
    dns.setDefaultResultOrder('ipv4first');
  }
}
