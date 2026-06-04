export class OpenAICompatibleProvider { constructor(public baseUrl: string, public apiKey: string, public model: string) {}
  async chat(messages: unknown[]){ const r=await fetch(`${this.baseUrl}/chat/completions`, { method:"POST", headers:{"content-type":"application/json", authorization:`Bearer ${this.apiKey}`}, body:JSON.stringify({ model:this.model, messages }) }); if(!r.ok) throw new Error(`OpenAI-compatible error ${r.status}`); return r.json(); }
}
