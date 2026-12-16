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

  // --- TEST 5: Fresh/empty store NEVER wipes Google Sheets via hasMeaningfulCloudData, saveAllNow, or pushToCloud ---
  const { hasMeaningfulCloudData } = await import('../services/store');
  const freshStorePath = '../services/store?empty_check=1';
  const freshDrivePath = '../services/driveDatabase?empty_check=1';
  const freshDriveDb = (await import(/* @vite-ignore */ freshDrivePath)) as typeof import('../services/driveDatabase');
  const { SchoolStore: EmptyStore } = (await import(/* @vite-ignore */ freshStorePath)) as typeof import('../services/store');

  // EmptyStore already has default cargosRH (6 items) and contractTemplates (1 item), yet has NO business data
  assert.equal(
    hasMeaningfulCloudData(EmptyStore.getFullDatabaseSnapshot()),
    false,
    'default seed cargosRH and contractTemplates must NOT trick store into pushing empty DB over cloud!'
  );

  let unexpectedSaveCount = 0;
  const prevFetch = (globalThis as any).fetch;
  (globalThis as any).fetch = async (input: any, init?: any) => {
    const urlStr = String(input);
    if (urlStr.includes('/api/drive-proxy')) {
      const body = init?.body ? JSON.parse(init.body) : {};
      if (body.action === 'save' || body.action === 'save_chunk') {
        unexpectedSaveCount++;
      }
      if (body.action === 'get') {
        return new Response(
          JSON.stringify({
            status: 'success',
            hasDatabase: false,
            data: {},
            rev: 0,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }
    return prevFetch(input, init);
  };

  freshDriveDb.saveDriveConfig({ webappUrl: VALID_GAS_URL, autoSync: true });
  await EmptyStore.saveAllNow({ reason: 'hide', forceCloud: true });
  await EmptyStore.saveAllNow({ reason: 'logout', forceCloud: true });
  assert.equal(unexpectedSaveCount, 0, 'saveAllNow(hide/logout) on empty store MUST NEVER call save!');

  let blockedEmptyManualPush = false;
  try {
    await EmptyStore.pushToCloud({ silent: false });
  } catch {
    blockedEmptyManualPush = true;
  }
  assert.equal(blockedEmptyManualPush, true, 'manual pushToCloud without allowEmptyOverwrite must block empty push!');
  assert.equal(unexpectedSaveCount, 0, 'no save request should be dispatched when blocked');

  // --- TEST 6: fetchFullDatabaseSnapshotFromGas handles chunked reads and fails safely on partial chunk error ---
  let chunkMockFail = false;
  (globalThis as any).fetch = async (input: any) => {
    const u = new URL(String(input));
    const action = u.searchParams.get('action');
    const chunkIndex = Number(u.searchParams.get('chunkIndex') || '0');
    const fullStr = JSON.stringify({ students: [{ id: 's-chunk-1', name: 'Aluno Chunk' }], _meta: { rev: 5 } });
    const half = Math.ceil(fullStr.length / 2);
    if (action === 'get') {
      return new Response(
        JSON.stringify({
          status: 'chunked',
          hasDatabase: true,
          rev: 5,
          totalChunks: 2,
          chunkSize: half,
          chunkIndex: 0,
          chunk: fullStr.slice(0, half),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (action === 'get_chunk' && chunkIndex === 1) {
      if (chunkMockFail) {
        return new Response(JSON.stringify({ status: 'error', message: 'Chunk failed' }), { status: 500 });
      }
      return new Response(
        JSON.stringify({
          status: 'chunked',
          rev: 5,
          chunkIndex: 1,
          chunk: fullStr.slice(half),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  };

  const chunkedOk = await driveUtils.fetchFullDatabaseSnapshotFromGas({ targetUrl: VALID_GAS_URL });
  assert.equal(chunkedOk.ok, true);
  assert.equal(chunkedOk.data?.students?.[0]?.id, 's-chunk-1');

  chunkMockFail = true;
  const chunkedFail = await driveUtils.fetchFullDatabaseSnapshotFromGas({ targetUrl: VALID_GAS_URL });
  assert.equal(chunkedFail.ok, false);
  assert.equal(chunkedFail.data, null, 'failed chunked read must return null so auth/public-enroll never saves {}');

  // --- TEST 7: Execute apps-script/Code.gs in Node VM sandbox to verify anti-wipe & populated-Sheets discovery ---
  const vm = await import('node:vm');
  const codeGsSource = fs.readFileSync(path.resolve(process.cwd(), 'apps-script/Code.gs'), 'utf8');

  const scriptProps = new Map<string, string>();
  const mockFolders: Record<string, any> = {};
  const mockFiles: Record<string, any> = {};
  const mockSpreadsheets: Record<string, any> = {};

  const makeMockFile = (id: string, name: string, content: string, parents: any[], mimeType = 'text/plain') => {
    const fileObj: any = {
      _id: id,
      _name: name,
      _content: content,
      _parents: parents,
      _trashed: false,
      _mimeType: mimeType,
      _updated: Date.now(),
      getId: () => id,
      getName: () => fileObj._name,
      isTrashed: () => fileObj._trashed,
      setTrashed: (t: boolean) => {
        fileObj._trashed = t;
      },
      getParents: () => {
        let i = 0;
        return { hasNext: () => i < fileObj._parents.length, next: () => fileObj._parents[i++] };
      },
      moveTo: (dest: any) => {
        for (const p of fileObj._parents) {
          p._files = p._files.filter((x: any) => x !== fileObj);
        }
        fileObj._parents = [dest];
        if (!dest._files.includes(fileObj)) dest._files.push(fileObj);
      },
      getBlob: () => ({ getDataAsString: () => fileObj._content }),
      setContent: (s: string) => {
        fileObj._content = s;
        fileObj._updated = Date.now();
      },
      getSize: () => fileObj._content.length,
      getLastUpdated: () => new Date(fileObj._updated),
      getMimeType: () => fileObj._mimeType,
      getUrl: () => `https://drive.google.com/file/d/${id}/view`,
    };
    for (const p of parents) {
      if (!p._files.includes(fileObj)) p._files.push(fileObj);
    }
    mockFiles[id] = fileObj;
    return fileObj;
  };

  const makeMockFolder = (id: string, name: string) => {
    const folderObj: any = {
      _id: id,
      _name: name,
      _subfolders: [] as any[],
      _files: [] as any[],
      getId: () => id,
      getName: () => name,
      isTrashed: () => false,
      getUrl: () => `https://drive.google.com/drive/folders/${id}`,
      getFoldersByName: (n: string) => {
        const list = folderObj._subfolders.filter((f: any) => f._name === n);
        let i = 0;
        return { hasNext: () => i < list.length, next: () => list[i++] };
      },
      createFolder: (n: string) => {
        const nf = makeMockFolder(`${id}_sub_${n}`, n);
        folderObj._subfolders.push(nf);
        return nf;
      },
      getFilesByName: (n: string) => {
        const list = folderObj._files.filter((f: any) => !f._trashed && f._name === n);
        let i = 0;
        return { hasNext: () => i < list.length, next: () => list[i++] };
      },
      getFiles: () => {
        const list = folderObj._files.filter((f: any) => !f._trashed);
        let i = 0;
        return { hasNext: () => i < list.length, next: () => list[i++] };
      },
      createFile: (n: string, content: string, mime?: string) => {
        return makeMockFile(`file_${Math.random().toString(36).slice(2)}`, n, content, [folderObj], mime);
      },
    };
    mockFolders[id] = folderObj;
    return folderObj;
  };

  const makeMockSheet = (name: string, matrix: any[][]) => {
    const sh: any = {
      _name: name,
      _matrix: matrix,
      getName: () => sh._name,
      getLastRow: () => sh._matrix.length,
      getLastColumn: () => (sh._matrix[0] ? sh._matrix[0].length : 1),
      clearContents: () => {
        sh._matrix = [];
      },
      clearFormats: () => {},
      setFrozenRows: () => {},
      getDataRange: () => ({ getValues: () => sh._matrix }),
      getRange: (r: number, c: number, numR = 1, numC = 1) => ({
        getValue: () => (sh._matrix[r - 1] && sh._matrix[r - 1][c - 1] !== undefined ? sh._matrix[r - 1][c - 1] : ''),
        getValues: () => {
          const out: any[][] = [];
          for (let ri = 0; ri < numR; ri++) {
            const rowOut: any[] = [];
            for (let ci = 0; ci < numC; ci++) {
              rowOut.push(
                sh._matrix[r - 1 + ri] && sh._matrix[r - 1 + ri][c - 1 + ci] !== undefined
                  ? sh._matrix[r - 1 + ri][c - 1 + ci]
                  : ''
              );
            }
            out.push(rowOut);
          }
          return out;
        },
        setValues: (vals: any[][]) => {
          sh._matrix = vals.map((row) => [...row]);
        },
        setValue: () => {},
        setBackground: () => {},
        setFontColor: () => {},
        setFontWeight: () => {},
      }),
    };
    return sh;
  };

  const makeMockSpreadsheet = (id: string, name: string, sheets: any[], parentFolder: any) => {
    const ssObj: any = {
      _id: id,
      _name: name,
      _sheets: sheets,
      getId: () => id,
      getName: () => name,
      getUrl: () => `https://docs.google.com/spreadsheets/d/${id}/edit`,
      getSheets: () => ssObj._sheets,
      getSheetByName: (n: string) => ssObj._sheets.find((s: any) => s.getName() === n) || null,
      insertSheet: (n: string) => {
        const s = makeMockSheet(n, []);
        ssObj._sheets.push(s);
        return s;
      },
      deleteSheet: (s: any) => {
        ssObj._sheets = ssObj._sheets.filter((x: any) => x !== s);
      },
    };
    mockSpreadsheets[id] = ssObj;
    makeMockFile(id, name, '', [parentFolder], 'application/vnd.google-apps.spreadsheet');
    return ssObj;
  };

  const rootFolder = makeMockFolder('root_1', 'SistemaEscolar_DB');
  const dataFolder = rootFolder.createFolder('AppDatabase_Data');
  const planilhasFolder = rootFolder.createFolder('Planilhas');
  rootFolder.createFolder('Checkpoints');
  rootFolder.createFolder('Backups');
  rootFolder.createFolder('Arquivos');

  // Empty duplicate spreadsheet cached as SE_SPREADSHEET_ID, while real populated spreadsheet exists in Planilhas!
  const emptySs = makeMockSpreadsheet(
    'ss_empty',
    'GUIE_ESCOLAR_DATABASE_SHEETS',
    [makeMockSheet('Alunos', [['Sem registros']])],
    planilhasFolder
  );
  const populatedSs = makeMockSpreadsheet(
    'ss_populated',
    'GUIE_ESCOLAR_DATABASE_SHEETS',
    [
      makeMockSheet('Alunos', [
        ['id', 'name', 'status'],
        ['alu-sheet-1', 'Maria da Planilha', 'Ativo'],
      ]),
      makeMockSheet('Cursos', [
        ['id', 'name', 'monthlyFee'],
        ['crs-1', 'Informática Pro', 199.9],
      ]),
    ],
    planilhasFolder
  );
  scriptProps.set('SE_ROOT_FOLDER_ID', rootFolder.getId());
  scriptProps.set('SE_SPREADSHEET_ID', emptySs.getId());
  // And simulate database_root.json having ONLY auth metadata (business arrays stripped)
  dataFolder.createFile('database_root.json', JSON.stringify({ userAccounts: [{ id: 'u1', email: 'admin@escola.com' }] }), 'text/plain');

  const gasCtx: any = {
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => scriptProps.get(k) ?? null,
        setProperty: (k: string, v: string) => scriptProps.set(k, String(v)),
        deleteProperty: (k: string) => scriptProps.delete(k),
      }),
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE', PRIVATE: 'PRIVATE' },
      Permission: { VIEW: 'VIEW', NONE: 'NONE' },
      getFolderById: (id: string) => mockFolders[id],
      getFileById: (id: string) => mockFiles[id],
      getFoldersByName: (n: string) => {
        const list = Object.values(mockFolders).filter((f: any) => f._name === n);
        let i = 0;
        return { hasNext: () => i < list.length, next: () => list[i++] };
      },
      getFilesByName: (n: string) => {
        const list = Object.values(mockFiles).filter((f: any) => !f._trashed && f._name === n);
        let i = 0;
        return { hasNext: () => i < list.length, next: () => list[i++] };
      },
      createFolder: (n: string) => makeMockFolder(`fold_${n}`, n),
    },
    SpreadsheetApp: {
      openById: (id: string) => mockSpreadsheets[id],
      create: (n: string) => makeMockSpreadsheet(`ss_new_${Date.now()}`, n, [makeMockSheet('Sheet1', [])], planilhasFolder),
    },
    CacheService: {
      getScriptCache: () => ({
        get: () => null,
        getAll: () => ({}),
        putAll: () => {},
        removeAll: () => {},
      }),
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {},
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt: string) => ({
        _text: txt,
        setMimeType: () => ({ getContent: () => txt }),
      }),
    },
    MimeType: { PLAIN_TEXT: 'text/plain', GOOGLE_SHEETS: 'application/vnd.google-apps.spreadsheet' },
    Utilities: { formatDate: () => '2026-12-16' },
    Session: { getScriptTimeZone: () => 'America/Sao_Paulo' },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create: () => {} }) }) }) }) },
    Logger: { log: () => {} },
  };
  vm.createContext(gasCtx);
  vm.runInContext(codeGsSource, gasCtx);

  // 7A) doGet('get') switches from ss_empty -> ss_populated AND reconstructs students & courses while keeping userAccounts!
  const getOut = JSON.parse(gasCtx.doGet({ parameter: { action: 'get', nocache: '1' } }).getContent());
  assert.equal(getOut.status, 'success');
  assert.equal(getOut.spreadsheetId, populatedSs.getId(), 'must automatically switch to populated spreadsheet');
  assert.equal(getOut.source, 'sheets-reconstructed');
  assert.equal(getOut.data.students[0].name, 'Maria da Planilha');
  assert.equal(getOut.data.courses[0].name, 'Informática Pro');
  assert.equal(getOut.data.userAccounts[0].email, 'admin@escola.com');

  // 7B) doPost('save') with empty collections must be BLOCKED by PREVENTED_EMPTY_OVERWRITE!
  const wipeAttemptOut = JSON.parse(
    gasCtx
      .doPost({
        postData: { contents: JSON.stringify({ action: 'save', data: { students: [], courses: [] } }) },
      })
      .getContent()
  );
  assert.equal(wipeAttemptOut.status, 'error');
  assert.equal(wipeAttemptOut.code, 'PREVENTED_EMPTY_OVERWRITE');
  assert.equal(populatedSs.getSheetByName('Alunos').getDataRange().getValues()[1][1], 'Maria da Planilha');

  // 7C) doPost('save') with mergeOnly: true updating inviteLinks must PRESERVE students & courses!
  const mergeSaveOut = JSON.parse(
    gasCtx
      .doPost({
        postData: {
          contents: JSON.stringify({
            action: 'save',
            mergeOnly: true,
            data: { userAccounts: [{ id: 'u1', email: 'admin@escola.com' }], inviteLinks: [{ id: 'inv-1', code: 'ABC' }] },
          }),
        },
      })
      .getContent()
  );
  assert.equal(mergeSaveOut.status, 'success');
  const afterMergeGet = JSON.parse(gasCtx.doGet({ parameter: { action: 'get', nocache: '1' } }).getContent());
  assert.equal(afterMergeGet.data.students[0].name, 'Maria da Planilha');
  assert.equal(afterMergeGet.data.inviteLinks[0].code, 'ABC');

  // =========================================================================
  // TEST 8: Exportação & Leitura Lossless das 53 Tabelas Sheets em .xlsx
  // =========================================================================
  const {
    buildExcelBufferFromSnapshot,
    parseSnapshotFromExcelBuffer,
    GOOGLE_SHEETS_TAB_MAP,
  } = await import('../utils/sheetsTemplateExport');
  const expectedTabCount = Object.keys(GOOGLE_SHEETS_TAB_MAP).length;
  assert.equal(expectedTabCount, 53, 'GOOGLE_SHEETS_TAB_MAP must include all 53 collections matching Code.gs');

  const richSnapshot = {
    schoolInfo: { name: 'Escola Modelo GUIE', cnpj: '12.345.678/0001-90', email: 'contato@escolamodelo.edu.br' },
    rbacConfig: {
      modules: [{ id: 'ponto', enabled: true }],
      roles: [{ roleId: 'professor', roleName: 'Professor', modules: { ponto: true } }],
    },
    courses: [{ id: 'crs-x1', name: 'Robotics & AI', monthlyFee: 350 }],
    students: [
      {
        id: 'stu-x1',
        name: '=SUM(1+1) Joana Silva',
        status: 'Ativo',
        photoUrl: '[MIDIA_EMBUTIDA_NO_JSON_DO_DRIVE:32100]',
        address: { street: 'Rua das Flores', number: '120', city: 'São Paulo' },
        parent: { name: 'Carlos Silva', cpf: '111.222.333-44' },
        academicHistory: [{ module: 'Módulo 1', grade: 9.5 }],
      },
    ],
    billets: [{ id: 'bil-x1', studentId: 'stu-x1', amount: 350, status: 'Aberto', dueDate: '2026-12-20' }],
    pedagogicalExecutions: [
      {
        id: 'exec-x1',
        colaboradorId: 'col-1',
        classId: 'cls-1',
        roomId: 'room-1',
        date: '2026-12-16',
        openedAt: '08:00',
        status: 'Em_Andamento',
      },
    ],
  };

  const { buffer: xlsxBuffer, tabsExported } = buildExcelBufferFromSnapshot(richSnapshot);
  assert.equal(tabsExported, 53);
  const parsedExcel = parseSnapshotFromExcelBuffer(xlsxBuffer);
  assert.equal(parsedExcel.snapshot.students.length, 1);
  assert.equal(parsedExcel.snapshot.students[0].name, '=SUM(1+1) Joana Silva');
  assert.equal(parsedExcel.snapshot.students[0].photoUrl, '', 'embedded media placeholder must be stripped');
  assert.equal(parsedExcel.snapshot.students[0].address.city, 'São Paulo');
  assert.equal(parsedExcel.snapshot.students[0].parent.name, 'Carlos Silva');
  assert.equal(parsedExcel.snapshot.students[0].academicHistory[0].grade, 9.5);
  assert.equal(parsedExcel.snapshot.courses[0].monthlyFee, 350);
  assert.equal(parsedExcel.snapshot.billets[0].amount, 350);
  assert.equal(parsedExcel.snapshot.pedagogicalExecutions[0].status, 'Em_Andamento');
  assert.equal(parsedExcel.snapshot.schoolInfo.name, 'Escola Modelo GUIE');
  assert.equal(parsedExcel.snapshot.rbacConfig.modules[0].id, 'ponto');

  // =========================================================================
  // TEST 9: Vercel Login Sem Env Vars, Rotação de Chave & Isolamento Multi-Tenant
  // =========================================================================
  const origEnv = {
    GAS_WEBAPP_URL: process.env.GAS_WEBAPP_URL,
    DRIVE_API_SECRET: process.env.DRIVE_API_SECRET,
    SESSION_SECRET: process.env.SESSION_SECRET,
    ADMIN_PASSCODE: process.env.ADMIN_PASSCODE,
  };
  delete process.env.GAS_WEBAPP_URL;
  delete process.env.DRIVE_API_SECRET;
  delete process.env.SESSION_SECRET;
  delete process.env.ADMIN_PASSCODE;

  try {
    const cryptoNode = await import('node:crypto');
    const sessionUtils = await import('../../api/_sessionUtils.js');
    const authModule = await import('../../api/_handlers/auth');
    const gAny: any = globalThis;

    // 9A) Token signed with K_local remains valid after K_cloud rotates into g.__learnupAuthSecret
    const kLocal = 'a'.repeat(64);
    const kCloud = 'b'.repeat(64);
    gAny.__learnupAuthSecret = kLocal;
    const encodedClaims = Buffer.from(
      JSON.stringify({
        sub: 'usr-1',
        role: 'master',
        email: 'diretor@escola.com',
        driveUrl: 'https://script.google.com/macros/s/SCHOOL_A/exec',
        exp: Date.now() + 60_000,
      }),
      'utf8'
    ).toString('base64url');
    const sigLocal = cryptoNode.createHmac('sha256', kLocal).update(encodedClaims).digest('base64url');
    const tokenSignedWithKLocal = `${encodedClaims}.${sigLocal}`;
    // Simulate cloud adopting kCloud while remembering kLocal in prevSecrets
    gAny.__learnupPrevSecrets = [kLocal, ...(Array.isArray(gAny.__learnupPrevSecrets) ? gAny.__learnupPrevSecrets : [])];
    gAny.__learnupAuthSecret = kCloud;
    const verifiedAfterRotation = sessionUtils.verifySignedSessionToken(tokenSignedWithKLocal);
    assert.ok(verifiedAfterRotation, 'Session token signed with K_local must stay valid after K_cloud rotation');
    assert.equal(verifiedAfterRotation?.role, 'master');

    // 9B) Request token & targetUrl extraction via multi-tenant headers
    const mockReqHeaders: any = {
      headers: {
        host: 'app.vercel.app',
        origin: 'https://app.vercel.app',
        'x-guie-target-url': 'https://script.google.com/macros/s/SCHOOL_B_DEPLOY_ID_12345/exec',
        'x-guie-api-token': 'SECRET_TENANT_B',
      },
    };
    assert.equal(
      sessionUtils.resolveTargetUrlFromRequest(mockReqHeaders),
      'https://script.google.com/macros/s/SCHOOL_B_DEPLOY_ID_12345/exec'
    );
    assert.equal(sessionUtils.resolveApiTokenFromRequest(mockReqHeaders), 'SECRET_TENANT_B');

    // 9C) /api/auth status works cleanly even when Vercel has zero env vars configured
    let capturedStatus = 0;
    let capturedJson: any = null;
    const resMock: any = {
      setHeader: () => {},
      status: (c: number) => {
        capturedStatus = c;
        return {
          json: (obj: any) => {
            capturedJson = obj;
          },
          end: () => {},
        };
      },
    };
    await authModule.default(
      {
        method: 'GET',
        query: { action: 'status' },
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
        },
        body: {},
      } as any,
      resMock
    );
    assert.equal(capturedStatus, 200);
    assert.equal(capturedJson?.status, 'success');
    assert.equal(typeof capturedJson?.hasAdmin, 'boolean');
    assert.equal(capturedJson?.requiresAdminPasscode, false);
    assert.equal(typeof capturedJson?.driveConnected, 'boolean');
  } finally {
    if (origEnv.GAS_WEBAPP_URL !== undefined) process.env.GAS_WEBAPP_URL = origEnv.GAS_WEBAPP_URL;
    if (origEnv.DRIVE_API_SECRET !== undefined) process.env.DRIVE_API_SECRET = origEnv.DRIVE_API_SECRET;
    if (origEnv.SESSION_SECRET !== undefined) process.env.SESSION_SECRET = origEnv.SESSION_SECRET;
    if (origEnv.ADMIN_PASSCODE !== undefined) process.env.ADMIN_PASSCODE = origEnv.ADMIN_PASSCODE;
  }

  console.log('✅ All 9 cloud, .xlsx mirror, multi-tenant Vercel auth, and Apps Script resilience test suites passed cleanly!');
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ Cloud resilience test failed:', err);
    process.exit(1);
  });
