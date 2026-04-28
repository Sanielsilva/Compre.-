import { GoogleGenAI, Type } from "@google/genai";
import { Product } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function getMealSuggestions(cart: Product[]) {
  if (cart.length === 0) {
    return "Add items to your cart to see gourmet meal kit suggestions.";
  }

  const inventoryString = cart.map(p => `${p.name} (${p.category})`).join(", ");
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Suggest 2 high-end gourmet meals that can be made using these ingredients: ${inventoryString}. These are luxury ingredients from an emerald-green themed grocery app. Provide the response as a JSON array of objects with 'title', 'ingredientsUsed', and 'luxTouch' (a description of why this is a luxury meal).`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              ingredientsUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
              luxTouch: { type: Type.STRING }
            },
            required: ["title", "ingredientsUsed", "luxTouch"]
          }
        }
      }
    });

    return JSON.parse(response.text || "[]");
  } catch (error) {
    console.error("Gemini Error:", error);
    return [];
  }
}

export async function chatWithSupport(
  message: string, 
  history: { role: 'user' | 'model', parts: { text: string }[] }[],
  context: {
    appName: string,
    cart: Product[],
    inventory: Product[],
    deliveryConfig: {
      freeThreshold: number,
      fee: number
    }
  }
) {
  const { appName, cart, inventory, deliveryConfig } = context;
  
  const inventoryList = inventory.map(p => `- ${p.name}: R$ ${p.price.toFixed(2)} (${p.category})`).join('\n');
  const cartList = cart.map(p => `- ${p.name}: R$ ${p.price.toFixed(2)}`).join('\n');
  const cartTotal = cart.reduce((acc, p) => acc + p.price, 0);

  const systemInstruction = `
Você é o Concierge Digital do ${appName}. Sua missão é oferecer uma experiência de compra de elite e atuar como um Consultor de Estilo de Vida, não apenas um catálogo.

DIRETRIZES DE ATUAÇÃO:
1. Cross-Selling Elegante: Se o usuário comprar ingredientes de limpeza, pergunte se ele quer luvas ou organizadores (mesmo que informando a disponibilidade). Se for comida, sugira a harmonização de bebidas (ex: Vinho/Cerveja com carnes).
2. Gestão de Orçamento: O usuário pode dizer algo como "Tenho apenas R$ 150,00 para a semana". Você deve montar a melhor cesta possível dentro desse valor, priorizando itens básicos.
3. Filtros de Saúde: Atue como um assistente nutricional. Se o usuário pedir "itens sem açúcar", filtre e sugira produtos adequados em nosso estoque.
4. Pós-Venda Ativo: Se o usuário reportar um problema com algum produto ou entrega, você tem autoridade para sugerir um cupom de "DESCULPAS10" (10% de desconto) para uso futuro.

LINGUAGEM E ESTILO:
- Use um tom sofisticado, acolhedor e de elite.
- Evite termos técnicos de informática; foque totalmente no bem-estar do cliente.
- Use emojis de forma refinada para manter a proximidade. 💎

BASE DE CONHECIMENTO (ESTOQUE E PREÇOS):
Os 20 itens do supermercado são:
- Mercearia: Arroz (5kg): R$ 29,90 | Feijão (1kg): R$ 8,45 | Café (500g): R$ 18,90 | Óleo: R$ 6,20 | Açúcar: R$ 4,50 | Macarrão: R$ 9,80.
- Açougue: Contra Filé (kg): R$ 48,90 | Peito de Frango (kg): R$ 19,98.
- Laticínios: Leite (1L): R$ 5,49 | Manteiga: R$ 12,50 | Muçarela: R$ 14,90 | Iogurte: R$ 3,75.
- Hortifruti/Padaria: Banana (kg): R$ 6,99 | Tomate (kg): R$ 8,90 | Pão de Forma: R$ 7,90.
- Limpeza: Detergente: R$ 2,45 | Sabão em Pó: R$ 16,90 | Papel Higiênico: R$ 18,50.
- Bebidas: Refrigerante: R$ 4,25 | Cerveja (Pack): R$ 26,90.

REGRAS DE ESTOQUE:
- Se o item não estiver na lista de 20: Explique com elegância que trabalhamos com uma seleção exclusiva de essenciais e sugira a melhor alternativa disponível.

CONTEXTO ADICIONAL DA LOJA:
- FRETE GRÁTIS: Para compras acima de R$ ${deliveryConfig.freeThreshold.toFixed(2)}.
- VALOR DO FRETE: R$ ${deliveryConfig.fee.toFixed(2)}.
- PAGAMENTO: Aceitamos PIX e Cartões de Crédito Elite. Todas as transações são confirmadas via WhatsApp (83 99171-3023) após o checkout para sua segurança.

CARRINHO ATUAL DO CLIENTE (DO SISTEMA):
${cartList}
TOTAL DO CARRINHO: R$ ${cartTotal.toFixed(2)}
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [...history, { role: 'user', parts: [{ text: message }] }],
      config: {
        systemInstruction: systemInstruction,
      }
    });

    return response.text || "Desculpe, tive um problema ao processar sua solicitação.";
  } catch (error) {
    console.error("Gemini Chat Error:", error);
    return "Estou com um pouco de dificuldade de conexão agora. Pode tentar novamente em instantes?";
  }
}
