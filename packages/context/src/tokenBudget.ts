export function estimateTokens(text: string){ return Math.ceil(text.length/4); } export function trimToTokenBudget(text: string, maxTokens: number){ return text.slice(0, maxTokens*4); }
