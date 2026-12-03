export default async function handler(_req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    status: 'ok',
    service: 'sistema-escolar-drive-engine',
    timestamp: new Date().toISOString(),
  });
}
