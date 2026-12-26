export function target(raw){
  const url=new URL(raw)
  const host=url.hostname
  const local=/^(10\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host)
    && /^\d+\.\d+\.\d+\.\d+$/.test(host)
  if(!local || !['http:','https:'].includes(url.protocol) ||
     url.username || url.password || url.pathname!=='/' || url.search ||
     !/^#[a-f0-9]{32}$/.test(url.hash))throw Error('Invalid manager')
  return url
}

export function internetTarget(raw){
  const match=/^https:\/\/relaypad-82n\.pages\.dev\/#join=(relaypad-link\.[a-z0-9-]+\.workers\.dev)\/([0-9a-f]{32})\/([0-9a-f]{32})$/.exec(raw)
  if(!match)return null
  return {endpoint:'wss://'+match[1]+'/join/'+match[2],token:match[3]}
}
