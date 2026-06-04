export type ChatMessage = { role: "system"|"user"|"assistant"; content: string };
export class OllamaProvider { constructor(public baseUrl = process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434", public model: string) {}
  async isReachable(){ try { const r=await fetch(`${this.baseUrl}/api/tags`); return r.ok; } catch { return false; } }
  async chat(messages: ChatMessage[], temperature=0.1){ const r=await fetch(`${this.baseUrl}/api/chat`, { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ model:this.model, messages, stream:false, options:{ temperature }}) }); if(!r.ok) throw new Error(`Ollama error ${r.status}`); const j:any=await r.json(); return j.message?.content ?? ""; }
}
