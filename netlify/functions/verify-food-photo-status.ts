function isGeminiConfigured(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
      status: 405,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        Allow: 'GET',
      },
    });
  }

  return new Response(JSON.stringify({ configured: isGeminiConfigured() }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
};
