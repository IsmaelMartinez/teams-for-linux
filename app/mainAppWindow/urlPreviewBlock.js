// The asyncgw subdomain is the tenant's region, for example no-prod.
function isUrlPreviewRequest(url) {
  if (!url?.includes('/urlp/v1/url/richInfo')) return false;
  try {
    const { hostname, pathname } = new URL(url);
    return pathname === '/urlp/v1/url/richInfo' && hostname.endsWith('.asyncgw.teams.microsoft.com');
  } catch {
    return false;
  }
}

module.exports = { isUrlPreviewRequest };
