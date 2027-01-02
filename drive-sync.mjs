#!/usr/bin/env node
/* Lists the configured Google Drive folders and writes drive-files.json.
   Run by .github/workflows/drive-sync.yml, or by hand:
     DRIVE_API_KEY=... node scripts/drive-sync.mjs
   Only needs a Drive API key: the folders must be public ("anyone with the link"). */

import fs from 'node:fs';
import path from 'node:path';

const API = process.env.DRIVE_API_BASE || 'https://www.googleapis.com/drive/v3';
const KEY = process.env.DRIVE_API_KEY || '';
const ROOT = process.env.DRIVE_ROOT || process.cwd();
const OUT = path.join(ROOT, 'drive-files.json');
const CFG = path.join(ROOT, 'drive-folders.json');

const FIELDS = 'nextPageToken,files(id,name,mimeType,size,modifiedTime,md5Checksum)';
const FOLDER = 'application/vnd.google-apps.folder';

function die(msg) { console.error('drive-sync: ' + msg); process.exit(1); }

async function listFolder(folderId) {
  const files = [];
  let pageToken = '';
  for (let page = 0; page < 50; page++) {
    const url = new URL(API + '/files');
    url.searchParams.set('q', `'${folderId}' in parents and trashed = false`);
    url.searchParams.set('key', KEY);
    url.searchParams.set('fields', FIELDS);
    url.searchParams.set('pageSize', '1000');
    url.searchParams.set('orderBy', 'name_natural');
    url.searchParams.set('includeItemsFromAllDrives', 'true');
    url.searchParams.set('supportsAllDrives', 'true');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const res = await fetch(url);
    const body = await res.text();
    if (!res.ok) {
      let msg = body.slice(0, 300);
      try { msg = JSON.parse(body).error.message || msg; } catch (e) {}
      throw new Error('Drive API said ' + res.status + ': ' + msg);
    }
    const data = JSON.parse(body);
    for (const f of data.files || []) {
      if (f.mimeType === FOLDER) continue;
      files.push(f);
    }
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }
  return files;
}

function entry(f, keyInLinks) {
  const id = f.id;
  const direct = 'https://www.googleapis.com/drive/v3/files/' + id + '?alt=media' + (keyInLinks ? '&key=' + encodeURIComponent(KEY) : '');
  return {
    id: id,
    name: f.name || 'file',
    mime: f.mimeType || '',
    size: f.size ? Number(f.size) : null,
    modified: f.modifiedTime || null,
    view: 'https://drive.google.com/file/d/' + id + '/view',
    download: 'https://drive.google.com/uc?export=download&id=' + id,
    direct: keyInLinks ? direct : null
  };
}

async function main() {
  if (!fs.existsSync(CFG)) die('drive-folders.json is missing');
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(CFG, 'utf8')); }
  catch (e) { die('drive-folders.json is not valid JSON: ' + e.message); }
  const keyInLinks = cfg.keyInLinks !== false;
  const modules = {};
  const errors = [];
  let total = 0;

  for (const m of cfg.modules || []) {
    const name = String(m.module || '').trim();
    const folderId = String(m.folderId || '').trim();
    if (!name || !folderId) continue;
    try {
      const files = await listFolder(folderId);
      modules[name] = files.map(f => entry(f, keyInLinks));
      total += files.length;
      console.log(name + ': ' + files.length + ' files');
    } catch (e) {
      errors.push({ module: name, error: e.message });
      console.error(name + ': ' + e.message);
    }
  }

  const out = {
    generated: new Date().toISOString(),
    keyInLinks: keyInLinks,
    modules: modules,
    errors: errors
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
  console.log('wrote ' + OUT + ' (' + total + ' files in ' + Object.keys(modules).length + ' modules)');
  if (!Object.keys(modules).length) console.log('no folder IDs configured yet, manifest is empty');
}

main().catch(e => die(e.message));
