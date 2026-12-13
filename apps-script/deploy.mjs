import { readFile } from 'node:fs/promises'

function required(name) {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Missing deployment setting: ${name}`)
  return value
}

async function request(url, options, label) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    const status = body.error?.status || (typeof body.error === 'string' ? body.error : '')
    throw new Error(`${label} failed (HTTP ${res.status}${status ? `, ${status}` : ''}).`)
  }
  return res.json()
}

const scriptId = required('APPS_SCRIPT_ID')
const deploymentId = required('APPS_SCRIPT_DEPLOYMENT_ID')
const oauth = new URLSearchParams({
  grant_type: 'refresh_token',
  client_id: required('GOOGLE_OAUTH_CLIENT_ID'),
  client_secret: required('GOOGLE_OAUTH_CLIENT_SECRET'),
  refresh_token: required('GOOGLE_OAUTH_REFRESH_TOKEN'),
})
const build = new URL('../dist/apps-script/', import.meta.url)
const files = await Promise.all([
  ['Code', 'SERVER_JS', 'Code.gs'],
  ['Index', 'HTML', 'Index.html'],
  ['appsscript', 'JSON', 'appsscript.json'],
].map(async ([name, type, filename]) => ({
  name, type, source: await readFile(new URL(filename, build), 'utf8'),
})))

const { webapp } = JSON.parse(files[2].source)
if (webapp?.executeAs !== 'USER_ACCESSING' || webapp?.access !== 'ANYONE') {
  throw new Error('Unexpected web app authorization settings.')
}

const { access_token: token } = await request('https://oauth2.googleapis.com/token', {
  method: 'POST',
  body: oauth,
}, 'Google authorization')
if (typeof token !== 'string' || !token) throw new Error('Google returned no access token.')

const project = `https://script.googleapis.com/v1/projects/${encodeURIComponent(scriptId)}`
const deployment = `${project}/deployments/${encodeURIComponent(deploymentId)}`
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
const existing = await request(deployment, { headers }, 'Lookup of the existing deployment')
const currentUrl = existing.entryPoints?.find(entry => entry.entryPointType === 'WEB_APP')?.webApp?.url
if (existing.deploymentId !== deploymentId || !currentUrl) {
  throw new Error('The target is not the existing web app deployment.')
}

const commit = process.env.GITHUB_SHA?.slice(0, 12)
const description = commit ? `Inventaris Yamaha from GitHub ${commit}` : 'Inventaris Yamaha release'
await request(`${project}/content`, {
  method: 'PUT', headers, body: JSON.stringify({ files }),
}, 'Upload of Apps Script project files')
const { versionNumber } = await request(`${project}/versions`, {
  method: 'POST', headers, body: JSON.stringify({ description }),
}, 'Creation of the Apps Script version')
if (!Number.isInteger(versionNumber)) throw new Error('Google returned no Apps Script version number.')

const updated = await request(deployment, {
  method: 'PUT', headers,
  body: JSON.stringify({ deploymentConfig: { scriptId, versionNumber, manifestFileName: 'appsscript', description } }),
}, 'Update of the existing deployment')
const newUrl = updated.entryPoints?.find(entry => entry.entryPointType === 'WEB_APP')?.webApp?.url
if (updated.deploymentId !== deploymentId || newUrl !== currentUrl || updated.deploymentConfig?.versionNumber !== versionNumber) {
  throw new Error('Deployment verification failed. Check the live deployment in Apps Script.')
}
console.log(`Published Apps Script version ${versionNumber}. The web app URL is unchanged.`)
