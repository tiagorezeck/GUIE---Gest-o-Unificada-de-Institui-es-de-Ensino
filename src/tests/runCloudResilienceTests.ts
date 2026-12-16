import assert from 'node:assert/strict';

// 1. Minimal deterministic browser polyfills for headless Node verification
function installBrowserPolyfills() {
  const lsStore = new Map<string, string>();
  const mockLocalStorage = {
    get length() {
      return lsStore.size;
    },
    clear() {
      lsStore.clear();
    },
    getItem(key: string) {
      return lsStore.has(key) ? lsStore.get(key)! : null;
    },
    key(index: number) {
      return Array.from(lsStore.keys())[index] ?? null;
    },
    removeItem(key: string) {
      lsStore.delete(key);
    },
    setItem(key: string, value: string) {
      lsStore.set(String(key), String(value));
    },
  };

  // In-memory IndexedDB mock supporting handles, media_blobs, sync_queue, collections_cache, local_backups
  const idbStores = new Map<string, Map<string, any>>();
  const ensureStore = (name: string) => {
    let s = idbStores.get(name);
    if (!s) {
      s = new Map<string, any>();
      idbStores.set(name, s);
    }
    return s;
  };
  ['handles', 'media_blobs', 'sync_queue', 'collections_cache', 'local_backups'].forEach(ensureStore);

  const makeRequest = (exec: () => any) => {
    const req: any = {
      result: undefined,
      error: null,
      onsuccess: null,
      onerror: null,
    };
    queueMicrotask(() => {
      try {
        req.result = exec();
        if (typeof req.onsuccess === 'function') req.onsuccess({ target: req });
      } catch (err) {
        req.error = err;
        if (typeof req.onerror === 'function') req.onerror({ target: req });
      }
    });
    return req;
  };

  const mockIndexedDB = {
    open(_name: string, _version?: number) {
      const openReq: any = {
        result: null,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      const dbObj: any = {
        objectStoreNames: {
          contains: (n: string) => idbStores.has(n),
        },
        createObjectStore: (n: string) => ensureStore(n),
        transaction(storeNames: string | string[]) {
          const names = Array.isArray(storeNames) ? storeNames : [storeNames];
          names.forEach(ensureStore);
          const tx: any = {
            oncomplete: null,
            onerror: null,
            objectStore(name: string) {
              const s = ensureStore(name);
              const finishTx = () => {
                queueMicrotask(() => {
                  if (typeof tx.oncomplete === 'function') tx.oncomplete();
                });
              };
              return {
                get: (k: string) => makeRequest(() => s.get(String(k))),
                put: (val: any, k?: string) =>
                  makeRequest(() => {
                    const key = k !== undefined ? String(k) : String(val?.id || '');
                    s.set(key, JSON.parse(JSON.stringify(val)));
                    finishTx();
                    return key;
                  }),
                delete: (k: string) =>
                  makeRequest(() => {
                    s.delete(String(k));
                    finishTx();
                  }),
                clear: () =>
                  makeRequest(() => {
                    s.clear();
                    finishTx();
                  }),
                getAll: () => makeRequest(() => Array.from(s.values())),
                openCursor: () => {
                  const entries = Array.from(s.entries());
                  let idx = 0;
                  const cursorReq: any = {
                    result: null,
                    onsuccess: null,
                    onerror: null,
                  };
                  const step = () => {
                    queueMicrotask(() => {
                      if (idx < entries.length) {
                        const [k, v] = entries[idx++];
                        cursorReq.result = {
                          key: k,
                          value: v,
                          continue: () => step(),
                        };
                      } else {
                        cursorReq.result = null;
                      }
                      if (typeof cursorReq.onsuccess === 'function') {
                        cursorReq.onsuccess({ target: cursorReq });
                      }
                    });
                  };
                  step();
                  return cursorReq;
                },
              };
            },
          };
          return tx;
        },
      };
      queueMicrotask(() => {
        openReq.result = dbObj;
        if (typeof openReq.onupgradeneeded === 'function') {
          openReq.onupgradeneeded({ target: openReq });
        }
        if (typeof openReq.onsuccess === 'function') {
          openReq.onsuccess({ target: openReq });
        }
      });
      return openReq;
    },
  };

  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).indexedDB = mockIndexedDB;
  if (!(globalThis as any).window) {
    (globalThis as any).window = {
      location: { origin: 'https://guie.example.com', search: '', href: 'https://guie.example.com/' },
      addEventListener: () => {},
      removeEventListener: () => {},
      scrollTo: () => {},
    };
  }
  Object.defineProperty(globalThis, 'navigator', {
    value: { ...(globalThis.navigator || {}), onLine: true },
    configurable: true,
  });

  return { lsStore, idbStores };
}

async function runTests() {
  const { idbStores } = installBrowserPolyfills();

  // Dynamic imports after polyfills
  const driveUtils = await import('../../api/_driveUtils.js');
  const sessionUtils = await import('../../api/_sessionUtils.js');
  const driveDb = await import('../services/driveDatabase');
  const offlineStorage = await import('../services/offlineStorage');
  const { SchoolStore } = await import('../services/store');

  const VALID_GAS_URL = 'https://script.google.com/macros/s/AKfycbxTestCloudResilience123456/exec';
  const SECOND_GAS_URL = 'https://script.google.com/macros/s/AKfycbxSecondSchoolDatabase7890/exec';

  // --- TEST 1: _driveUtils URL validation & /tmp serverless config resilience ---
  assert.equal(driveUtils.validateGasUrl(VALID_GAS_URL).valid, true);
  assert.equal(driveUtils.validateGasUrl('http://script.google.com/macros/s/abc/exec').valid, false);
  assert.equal(driveUtils.validateGasUrl('https://evil.example.com/macros/s/abc/exec').valid, false);
  assert.equal(
    driveUtils.validateGasUrl('https://script.google.com/macros/s/AKfycbxTest123/dev').valid,
    false
  );

  // Check read/write config in memory/file without leaving test artifacts
  const fs = await import('node:fs');
  const path = await import('node:path');
  const localCfgPath = path.resolve(process.cwd(), 'server-config.json');
  const hadLocalCfg = fs.existsSync(localCfgPath);
  const prevLocalCfg = hadLocalCfg ? fs.readFileSync(localCfgPath, 'utf8') : null;
  try {
    const wrote = driveUtils.writeLocalServerConfig({ webappUrl: VALID_GAS_URL, autoSync: true });
    assert.equal(wrote.config.webappUrl, VALID_GAS_URL);
    const resolvedServer = driveUtils.resolveEffectiveServerConfig();
    assert.equal(resolvedServer.webappUrl, VALID_GAS_URL);
  } finally {
    if (hadLocalCfg && prevLocalCfg !== null) {
      fs.writeFileSync(localCfgPath, prevLocalCfg, 'utf8');
    } else if (!hadLocalCfg && fs.existsSync(localCfgPath)) {
      fs.unlinkSync(localCfgPath);
    }
  }

  // --- TEST 2: _sessionUtils X-Guie-Target-Url & multi-key HMAC continuity ---
  const resolvedHeaderUrl = sessionUtils.resolveTargetUrlFromRequest({
    headers: { 'x-guie-target-url': SECOND_GAS_URL },
  });
  assert.equal(resolvedHeaderUrl, SECOND_GAS_URL);
  assert.equal(
    sessionUtils.resolveTargetUrlFromRequest({ headers: { 'x-guie-target-url': 'https://bad.host/x' } }),
    undefined
  );

  // Simulate token created under one candidate key and verified while env secret rotates
  const nodeCrypto = await import('node:crypto');
  process.env.DRIVE_API_SECRET = 'test-drive-secret-key-at-least-32-chars-long-001';
  const encodedPayload = Buffer.from(
    JSON.stringify({
      sub: 'usr-1',
      name: 'Gestor Teste',
      role: 'master',
      exp: Date.now() + 60_000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = nodeCrypto
    .createHmac('sha256', sessionUtils.getSessionSigningKey())
    .update(encodedPayload)
    .digest('base64url');
  const token = `${encodedPayload}.${sig}`;
  assert.equal(sessionUtils.verifySignedSessionToken(token)?.sub, 'usr-1');
  // Even if SESSION_SECRET is later added on a warm/cold lambda, verification still accepts tokens signed by DRIVE_API_SECRET
  process.env.SESSION_SECRET = 'another-session-secret-key-at-least-32-chars-002';
  assert.equal(sessionUtils.verifySignedSessionToken(token)?.role, 'master');
  delete process.env.SESSION_SECRET;
  delete process.env.DRIVE_API_SECRET;

  // --- TEST 3: driveDatabase caches Sheets & Drive folder links across errors & falls back from proxy 504 ---
  let fetchMode: 'proxy_504_then_direct' | 'all_down' | 'cloud_online' = 'proxy_504_then_direct';
  let remoteCloudRev = 10;
  let remoteStudents: any[] = [
    {
      id: 'st-remote-1',
      name: 'Aluno Remoto Existente',
      email: 'remoto@escola.com',
      phone: '11999990001',
      cpf: '111.111.111-11',
      course: 'Informática',
      classId: 'cls-1',
      className: 'Info Manhã',
      status: 'Ativo',
      enrollmentDate: '2026-01-10',
      monthlyFee: 199.9,
      academicHistory: [],
    },
  ];
  let lastSavedSnapshot: any = null;

  (globalThis as any).fetch = async (input: any, init?: any) => {
    const urlStr = String(input);

    if (urlStr.includes('/api/server-config')) {
      return new Response(
        JSON.stringify({
          webappUrl: VALID_GAS_URL,
          hasToken: false,
          source: 'server-config',
          autoSync: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (urlStr.includes('/api/drive-proxy')) {
      if (fetchMode === 'proxy_504_then_direct' || fetchMode === 'all_down') {
        return new Response('FUNCTION_INVOCATION_TIMEOUT', { status: 504 });
      }
      const u = new URL(urlStr, 'https://guie.example.com');
      const action = u.searchParams.get('action') || (init?.body ? JSON.parse(init.body).action : 'get');
      if (action === 'get') {
        return new Response(
          JSON.stringify({
            status: 'success',
            source: 'drive-json',
            hasDatabase: true,
            rev: remoteCloudRev,
            spreadsheetName: 'GUIE_ESCOLAR_DATABASE_SHEETS',
            spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/SHEET_ABC/edit',
            spreadsheetId: 'SHEET_ABC',
            exportXlsxUrl: 'https://docs.google.com/spreadsheets/d/SHEET_ABC/export?format=xlsx',
            folders: {
              rootUrl: 'https://drive.google.com/drive/folders/ROOT_123',
              planilhasUrl: 'https://drive.google.com/drive/folders/PLANILHAS_123',
              backupUrl: 'https://drive.google.com/drive/folders/BACKUP_123',
            },
            data: {
              students: remoteStudents,
              _meta: { rev: remoteCloudRev },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (action === 'save') {
        const body = JSON.parse(init.body);
        remoteCloudRev += 1;
        lastSavedSnapshot = body.data;
        if (Array.isArray(body.data?.students)) {
          remoteStudents = body.data.students;
        }
        return new Response(
          JSON.stringify({
            status: 'success',
            success: true,
            rev: remoteCloudRev,
            spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/SHEET_ABC/edit',
            exportXlsxUrl: 'https://docs.google.com/spreadsheets/d/SHEET_ABC/export?format=xlsx',
            folders: {
              rootUrl: 'https://drive.google.com/drive/folders/ROOT_123',
              planilhasUrl: 'https://drive.google.com/drive/folders/PLANILHAS_123',
              backupUrl: 'https://drive.google.com/drive/folders/BACKUP_123',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Direct Google Apps Script fallback URL
    if (urlStr.startsWith(VALID_GAS_URL)) {
      if (fetchMode === 'all_down') {
        throw new Error('Network disconnected while contacting Google Apps Script');
      }
      const u = new URL(urlStr);
      const action = u.searchParams.get('action') || (init?.body ? JSON.parse(init.body).action : 'get');
      if (action === 'ping' || action === 'get') {
        return new Response(
          JSON.stringify({
            status: 'success',
            success: true,
            hasDatabase: true,
            rev: remoteCloudRev,
            spreadsheetName: 'GUIE_ESCOLAR_DATABASE_SHEETS',
            spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/SHEET_ABC/edit',
            spreadsheetId: 'SHEET_ABC',
            exportXlsxUrl: 'https://docs.google.com/spreadsheets/d/SHEET_ABC/export?format=xlsx',
            folders: {
              rootUrl: 'https://drive.google.com/drive/folders/ROOT_123',
              planilhasUrl: 'https://drive.google.com/drive/folders/PLANILHAS_123',
              backupUrl: 'https://drive.google.com/drive/folders/BACKUP_123',
            },
            data: {
              students: remoteStudents,
              _meta: { rev: remoteCloudRev },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    return new Response(JSON.stringify({ status: 'error', message: 'Unhandled mock URL: ' + urlStr }), {
      status: 404,
    });
  };

  driveDb.saveDriveConfig({ webappUrl: VALID_GAS_URL, manualOverride: true, autoSync: true });
  await driveDb.hydrateRuntimeConfig();

  // Execute ping/get while Vercel proxy returns 504 -> must fallback transparently to direct GAS
  const directRes = await driveDb.fetchFromGoogleDrive(VALID_GAS_URL, undefined, { nocache: true });
  assert.equal(directRes.status, 'success');
  assert.equal(directRes.spreadsheetUrl, 'https://docs.google.com/spreadsheets/d/SHEET_ABC/edit');
  assert.equal(directRes.folders.rootUrl, 'https://drive.google.com/drive/folders/ROOT_123');

  // Even when Drive enters error state, Sheets & Folder URLs remain cached and accessible!
  driveDb.saveDriveConfig({ syncStatus: 'error', lastMessage: 'Simulação de queda de internet' });
  const cfgDuringError = driveDb.getDriveConfig();
  assert.equal(cfgDuringError.syncStatus, 'error');
  assert.equal(cfgDuringError.spreadsheetUrl, 'https://docs.google.com/spreadsheets/d/SHEET_ABC/edit');
  assert.equal(cfgDuringError.exportXlsxUrl, 'https://docs.google.com/spreadsheets/d/SHEET_ABC/export?format=xlsx');
  assert.equal(cfgDuringError.folders?.rootUrl, 'https://drive.google.com/drive/folders/ROOT_123');
  assert.equal(cfgDuringError.folders?.planilhasUrl, 'https://drive.google.com/drive/folders/PLANILHAS_123');

  // --- TEST 4: Zero local data loss on disconnect, reload & reconnect merge in SchoolStore ---
  fetchMode = 'cloud_online';
  const okBoot = await SchoolStore.bootstrapFromCloud();
  assert.equal(okBoot, true);
  assert.equal(SchoolStore.state.students.length, 1);

  // Now simulate total cloud outage right when user adds a new student while still online
  fetchMode = 'all_down';
  const newStudent = SchoolStore.addStudent({
    name: 'Aluno Novo Durante Queda',
    email: 'novo@escola.com',
    phone: '11988887777',
    cpf: '222.222.222-22',
    rg: '12.345.678-9',
    birthDate: '2005-05-10',
    gender: 'Outro',
    address: {
      street: 'Rua Teste',
      number: '100',
      neighborhood: 'Centro',
      city: 'São Paulo',
      state: 'SP',
      zip: '01000-000',
    },
    parent: {
      name: 'Responsável Teste',
      cpf: '333.333.333-33',
      relationship: 'Pai/Mãe',
      phone: '11988887777',
      email: 'resp@escola.com',
      isFinancialResponsible: true,
    },
    courseId: 'crs-adm',
    courseName: 'Administração',
    classId: 'cls-2',
    className: 'Adm Noite',
    status: 'Ativo',
    enrollmentDate: '2026-03-01',
    monthlyFee: 249.9,
    dueDay: 10,
    documents: [],
  });

  // Push fails due to outage
  let pushFailed = false;
  try {
    await SchoolStore.pushToCloud({ silent: false });
  } catch {
    pushFailed = true;
  }
  assert.equal(pushFailed, true);

  // Allow microtasks for IndexedDB saveCollectionToIndexedDB & pending sync meta
  await new Promise((r) => setTimeout(r, 40));

  const savedIdbStudents = idbStores.get('collections_cache')?.get('students');
  assert.ok(Array.isArray(savedIdbStudents), 'students must be saved in IndexedDB immediately');
  assert.ok(
    savedIdbStudents.some((s: any) => s.id === newStudent.id),
    'new student added before disconnect must exist in IndexedDB'
  );
  const pendingMeta = await offlineStorage.loadPendingSyncMetaFromIndexedDB();
  assert.ok(pendingMeta?.dirtyCollections?.includes('students'), 'pending dirty metadata must persist in IndexedDB');

  // Simulate a REAL browser page reload (fresh module instances with empty RAM state & liveWrittenKeys)
  const reloadedDrivePath = '../services/driveDatabase?reload=1';
  const reloadedStorePath = '../services/store?reload=1';
  const reloadedDriveDb = (await import(
    /* @vite-ignore */ reloadedDrivePath
  )) as typeof import('../services/driveDatabase');
  const { SchoolStore: ReloadedStore } = (await import(
    /* @vite-ignore */ reloadedStorePath
  )) as typeof import('../services/store');
  assert.equal(ReloadedStore.state.students.some((s: any) => s.id === newStudent.id), false);

  const bootOfflineRes = await ReloadedStore.bootstrapFromCloud();
  assert.equal(bootOfflineRes, false);
  assert.ok(
    ReloadedStore.state.students.some((s: any) => s.id === newStudent.id),
    'local student must be recovered from IndexedDB after full page reload even when cloud fails!'
  );
  assert.equal(
    reloadedDriveDb.getDriveConfig().spreadsheetUrl,
    'https://docs.google.com/spreadsheets/d/SHEET_ABC/edit',
    'Google Sheets URL must still be available after reload & failed bootstrap!'
  );

  // Simulate another device adding st-remote-2 in the cloud before connection recovers
  remoteStudents = [
    ...remoteStudents,
    {
      id: 'st-remote-2',
      name: 'Aluno Outro Dispositivo',
      email: 'outro@escola.com',
      phone: '11977776666',
      cpf: '333.333.333-33',
      course: 'Inglês',
      classId: 'cls-3',
      className: 'Inglês Tarde',
      status: 'Ativo',
      enrollmentDate: '2026-03-02',
      monthlyFee: 180,
      academicHistory: [],
    },
  ];
  remoteCloudRev += 1;

  // Cloud comes back online -> bootstrap merges local newStudent + remote st-remote-2 and pushes merged list!
  fetchMode = 'cloud_online';
  ReloadedStore.resetBootstrapLock();
  const recovered = await ReloadedStore.bootstrapFromCloud();
  assert.equal(recovered, true);
  const mergedIds = ReloadedStore.state.students.map((s: any) => s.id);
  assert.ok(mergedIds.includes('st-remote-1'), 'existing remote student kept');
  assert.ok(mergedIds.includes('st-remote-2'), 'new remote student pulled during reconnect merge');
  assert.ok(mergedIds.includes(newStudent.id), 'local unsynced student preserved & merged without overwrite!');
  assert.ok(
    Array.isArray(lastSavedSnapshot?.students) &&
      lastSavedSnapshot.students.some((s: any) => s.id === newStudent.id),
    'merged snapshot including local student must be pushed to Google Drive!'
  );

  console.log('✅ All 4 cloud & local resilience test suites passed cleanly!');
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ Cloud resilience test failed:', err);
    process.exit(1);
  });
