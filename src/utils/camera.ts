export interface CameraOpenResult {
  stream: MediaStream;
  label?: string;
}

/**
 * Abre a câmera frontal / webcam com fallback progressivo de constraints,
 * evitando falhas comuns em notebooks (OverconstrainedError / facingMode).
 */
export async function openFrontCameraStream(): Promise<CameraOpenResult> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const isSecure = typeof window !== 'undefined' ? window.isSecureContext : true;
    throw new Error(
      isSecure
        ? 'Este navegador ou janela incorporada não oferece suporte à API de câmera.'
        : 'A câmera exige conexão segura (HTTPS) ou localhost para funcionar.'
    );
  }

  const attempts: MediaStreamConstraints[] = [
    { video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
    { video: { facingMode: { ideal: 'user' } }, audio: false },
    { video: true, audio: false },
  ];

  let lastError: any = null;

  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const track = stream.getVideoTracks()[0];
      return { stream, label: track?.label };
    } catch (err: any) {
      lastError = err;
      // Se o usuário ou política negou explicitamente permissão, não adianta tentar outras constraints
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError' || err?.name === 'SecurityError') {
        break;
      }
    }
  }

  // Última tentativa enumerando dispositivos de vídeo explicitamente
  if (
    lastError?.name !== 'NotAllowedError' &&
    lastError?.name !== 'PermissionDeniedError' &&
    lastError?.name !== 'SecurityError' &&
    typeof navigator.mediaDevices.enumerateDevices === 'function'
  ) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter((d) => d.kind === 'videoinput');
      for (const dev of videoDevices) {
        if (!dev.deviceId) continue;
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: dev.deviceId } },
            audio: false,
          });
          const track = stream.getVideoTracks()[0];
          return { stream, label: track?.label };
        } catch (err) {
          lastError = err;
        }
      }
    } catch {
      // ignore enumeration errors
    }
  }

  const errName = lastError?.name || '';
  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
    throw new Error(
      'Permissão da câmera bloqueada pelo navegador ou pela janela incorporada. Libere o acesso à câmera na barra de endereço ou abra em uma nova aba.'
    );
  }
  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    throw new Error('Nenhuma câmera/webcam foi encontrada conectada neste equipamento.');
  }
  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    throw new Error(
      'A câmera está ocupada por outro aplicativo ou aba (ex: Zoom, Meet, Teams). Feche o outro app e tente novamente.'
    );
  }

  throw new Error(lastError?.message || 'Não foi possível iniciar a câmera deste dispositivo.');
}
