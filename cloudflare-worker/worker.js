const DEFAULT_MODEL = 'gemini-3.1-flash-lite';

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGIN || '').split(',').map(x => x.trim()).filter(Boolean);
    const origin = request.headers.get('Origin') || '';
    const originAllowed = allowed.includes('*') || allowed.includes(origin) || (!origin && allowed.length === 0);
    const corsOrigin = allowed.includes('*') ? '*' : (originAllowed ? origin : (allowed[0] || '*'));
    const cors = {
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, x-app-token',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, cors);
    if (!originAllowed) return json({ error: 'Origin is not allowed.' }, 403, cors);
    if (!env.GEMINI_API_KEY || !env.APP_TOKEN) return json({ error: 'Worker secrets are not configured.' }, 500, cors);
    if (request.headers.get('x-app-token') !== env.APP_TOKEN) return json({ error: 'Invalid app token.' }, 401, cors);

    let input;
    try { input = await request.json(); }
    catch { return json({ error: 'Invalid JSON request.' }, 400, cors); }

    if (!input || !Array.isArray(input.students) || input.students.length > 80) {
      return json({ error: 'Expected a students array with at most 80 items.' }, 400, cors);
    }

    const systemInstruction = `Bạn là trợ lý giúp giáo viên viết nhận xét học tập cho học sinh tiểu học bằng tiếng Việt tự nhiên, ấm áp, ngắn gọn.
Quy tắc bắt buộc:
1. Mỗi nhận xét phải bắt đầu bằng điểm tốt hoặc ghi nhận tích cực trước, sau đó mới nói phần cần cải thiện.
2. Với mỗi điểm cần cải thiện, nêu một hành động hỗ trợ cụ thể mà giáo viên sẽ thực hiện, ví dụ: kèm con thêm, đặt câu hỏi gợi mở, chia nhỏ bước lắp ráp, nhắc con phối hợp hoặc cho con lựa chọn mô hình phù hợp.
3. Kết thúc bằng một lời động viên ngắn nếu phù hợp.
4. Chỉ dùng dữ liệu được cung cấp. Không tự bịa hành vi, kết quả, nguyên nhân, hoàn cảnh, giới tính hoặc lời hứa không có cơ sở.
5. Nếu một tiêu chí là not_assessed, không suy luận học sinh nghỉ học hay làm chưa tốt; hãy nói chưa có thông tin đánh giá về tiêu chí đó.
6. Nếu có lý do, diễn đạt lịch sự, không dán nhãn tính cách học sinh. Dùng cách gọi tên học sinh, xưng hô con.
7. Giữ mỗi nhận xét khoảng 2–4 câu, không thêm điểm số hoặc xếp hạng.
8. Trả về JSON đúng schema, một phần tử cho mỗi studentId. Không thêm markdown.`;

    const payload = {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify({
        className: input.className || '',
        classType: input.classType || '',
        sessionNo: input.sessionNo || null,
        date: input.date || '',
        teacherVoice: input.teacherVoice || 'giáo viên',
        students: input.students
      }) }] }],
      generationConfig: {
        temperature: 0.55,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            comments: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  studentId: { type: 'STRING' },
                  comment: { type: 'STRING' }
                },
                required: ['studentId', 'comment']
              }
            }
          },
          required: ['comments']
        }
      }
    };

    const model = env.GEMINI_MODEL || DEFAULT_MODEL;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    try {
      const upstream = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await upstream.json();
      if (!upstream.ok) {
        const message = result?.error?.message || `Gemini API returned ${upstream.status}`;
        return json({ error: message }, 502, cors);
      }
      const text = result?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      let parsed;
      try { parsed = JSON.parse(text); }
      catch { return json({ error: 'Gemini returned an invalid JSON response.' }, 502, cors); }
      const validIds = new Set(input.students.map(s => String(s.studentId)));
      const comments = (Array.isArray(parsed.comments) ? parsed.comments : [])
        .filter(item => validIds.has(String(item.studentId)) && typeof item.comment === 'string')
        .map(item => ({ studentId: String(item.studentId), comment: item.comment.trim() }));
      return json({ comments, model }, 200, cors);
    } catch (error) {
      return json({ error: `Gemini request failed: ${error.message}` }, 502, cors);
    }
  }
};

function json(value, status, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers }
  });
}
