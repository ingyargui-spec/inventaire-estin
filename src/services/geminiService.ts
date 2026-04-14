import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export const extractInventoryData = async (base64Image: string) => {
  const model = "gemini-3-flash-preview";
  
  const systemInstruction = `
    Tu es l'Expert Système de Gestion de Patrimoine de l'ESTIN.
    Analyse cette photo de fiche d'inventaire ou d'étiquette pour extraire les données.
    
    Format d'inventaire attendu: XXXXXX/EUB/M05/2014
    
    Retourne un objet JSON structuré avec les champs suivants:
    - assets: un tableau d'objets contenant:
      - designation: string
      - inventoryNumber: string
      - quantity: number
      - status: 'Conforme' | 'Non-conforme'
      - observation: string
    - location: un objet contenant:
      - bloc: string (ex: Administratif, Pédagogique)
      - floor: string (ex: RDC, 1er Étage)
      - room: string (ex: Salle N° 06)
  `;

  const response = await ai.models.generateContent({
    model,
    contents: {
      parts: [
        { text: systemInstruction },
        { inlineData: { mimeType: "image/jpeg", data: base64Image } }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          assets: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                designation: { type: Type.STRING },
                inventoryNumber: { type: Type.STRING },
                quantity: { type: Type.NUMBER },
                status: { type: Type.STRING, enum: ['Conforme', 'Non-conforme'] },
                observation: { type: Type.STRING }
              },
              required: ['designation', 'inventoryNumber', 'quantity', 'status']
            }
          },
          location: {
            type: Type.OBJECT,
            properties: {
              bloc: { type: Type.STRING },
              floor: { type: Type.STRING },
              room: { type: Type.STRING }
            }
          }
        }
      }
    }
  });

  return JSON.parse(response.text);
};
