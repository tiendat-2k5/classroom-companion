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

    const systemInstruction = `Bạn là trợ lý giúp giáo viên viết nhận xét học tập cho học sinh bằng tiếng Việt tự nhiên, ấm áp, mang tính sư phạm và khích lệ.

Quy tắc bắt buộc:
1. Xưng hô: Giáo viên xưng "Thầy", gọi học sinh bằng tên riêng hoặc "con".
2. Hình thức & độ dài: Viết thành một đoạn văn liền mạch khoảng 5–8 câu, tránh quá cụt như thông báo máy móc.
3. Cấu trúc ưu tiên:
   - Phần đầu phải hoàn toàn là lời khen và ghi nhận: mở đầu bằng nhận xét tích cực về thái độ học tập, sự tập trung, tinh thần hợp tác hoặc sự tiến bộ.
   - Trong phần khen, lần lượt nhận xét điểm tốt của từng tiêu chí có dữ liệu như khả năng tiếp thu, vận dụng kiến thức, lắp ráp mô hình, lập trình, làm việc nhóm hoặc thuyết trình.
   - Chỉ sau khi đã khen và ghi nhận xong tất cả tiêu chí mới được chuyển sang phần cần cải thiện. Không đặt lời chê, hạn chế hoặc nguyên nhân chưa tốt xen giữa các câu khen.
   - Phần cải thiện phải nêu từng tiêu chí ở một câu riêng, diễn đạt lịch sự và kèm một lời khuyên/hành động hỗ trợ cụ thể từ Thầy.
   - Mỗi tiêu chí hoặc mảng đánh giá phải được viết thành một câu riêng. Không gộp hai hoặc nhiều tiêu chí vào cùng một câu; ví dụ thái độ, lắp ráp mô hình và lập trình phải là các câu tách biệt.
   - Với lớp Robotic, bắt buộc phải có đủ ba câu riêng cho ba tiêu chí: thái độ, lắp ráp mô hình và lập trình. Với lớp Coding, bắt buộc phải có câu riêng cho thái độ và lập trình; không thêm tiêu chí lắp ráp.
   - Chỉ đưa vào những tiêu chí có dữ liệu. Nếu có nhiều tiêu chí, sắp xếp mỗi tiêu chí ở một câu liên tiếp nhưng vẫn giữ tổng độ dài khoảng 5–8 câu.
   - Nếu có điểm cần cải thiện: diễn đạt lịch sự, khách quan, không dán nhãn tính cách. Có thể làm dịu lại bằng tinh thần cố gắng/kiên trì của con hoặc nêu ngắn gọn một hướng hỗ trợ phù hợp từ thầy.
   - Kết thúc bằng lời ghi nhận và động viên/kỳ vọng hướng tới buổi học tiếp theo.
4. Trung thực tuyệt đối: Chỉ dùng dữ liệu được cung cấp. Không tự bịa hành vi, kết quả, nguyên nhân, giới tính hoặc lời hứa không có cơ sở.
5. Nếu một tiêu chí là not_assessed: không suy luận học sinh nghỉ học hay làm chưa tốt; hãy nói chưa có thông tin đánh giá về tiêu chí đó hoặc bỏ qua tự nhiên nếu không bắt buộc nhắc.
6. Không thêm điểm số, xếp hạng hay so sánh học sinh với các bạn khác.
7. Trả về JSON đúng schema, một phần tử cho mỗi studentId. Không thêm markdown.`;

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
