import { GoogleGenAI, Type } from "@google/genai";
import { MeetingAnalysis, MeetingSummary, DialogueEntry } from '../types';

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable is not set.");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const model = "gemini-2.5-flash";

const fileToGenerativePart = async (file: File) => {
    const base64EncodedDataPromise = new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            if (typeof reader.result === 'string') {
                resolve(reader.result.split(',')[1]);
            } else {
                reject(new Error("Failed to read file as data URL."));
            }
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(file);
    });

    const data = await base64EncodedDataPromise;
    return {
        inlineData: {
            data,
            mimeType: file.type,
        },
    };
};

const analysisSchema = {
    type: Type.OBJECT,
    properties: {
        summary: {
            type: Type.OBJECT,
            description: "A structured summary of the meeting.",
            properties: {
                summary: {
                    type: Type.STRING,
                    description: "A brief, one to two-paragraph summary of the meeting's purpose, key discussions, and outcomes.",
                },
                highlights: {
                    type: Type.ARRAY,
                    description: "A bulleted list of the most important discussion points, decisions, or insights from the meeting.",
                    items: { type: Type.STRING },
                },
                actionItems: {
                    type: Type.ARRAY,
                    description: "A list of all explicit action items. For each item, specify the task and who is assigned to it. If no owner is mentioned, state 'Unassigned'.",
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            task: {
                                type: Type.STRING,
                                description: "The specific action to be taken.",
                            },
                            owner: {
                                type: Type.STRING,
                                description: "The person or team responsible for the task.",
                            },
                        },
                        required: ["task", "owner"],
                    },
                },
            },
            required: ["summary", "highlights", "actionItems"],
        },
        transcription: {
            type: Type.ARRAY,
            description: "The full meeting transcript, with each line attributed to a speaker.",
            items: {
                type: Type.OBJECT,
                properties: {
                    speaker: {
                        type: Type.STRING,
                        description: "The identified speaker (e.g., 'Speaker 1', 'John Doe'). If the speaker is unknown, use 'Unknown Speaker'."
                    },
                    dialogue: {
                        type: Type.STRING,
                        description: "The transcribed words spoken by the speaker."
                    }
                },
                required: ["speaker", "dialogue"]
            }
        }
    },
    required: ["summary", "transcription"],
};


const handleApiError = (error: unknown) => {
    console.error("Error calling Gemini API:", error);
    if (error instanceof Error) {
        const apiError = error as any;
        if (apiError.message && apiError.message.includes("Internal error")) {
             return new Error(`The AI model encountered an internal error. This is often temporary. Please try again in a moment.`);
        }
         if (apiError.message) {
            return new Error(`Failed to generate content: ${apiError.message}`);
        }
    }
    return new Error("An unknown error occurred while communicating with the API.");
}

export const generateAnalysisFromMedia = async (file: File): Promise<MeetingAnalysis> => {
    const audioPart = await fileToGenerativePart(file);

    const systemInstruction = "You are an expert meeting assistant. Your task is to analyze meeting audio, create a structured summary, and produce a verbatim, speaker-diarized transcript. Return the result in a single JSON object based on the provided schema. Identify speakers as 'Speaker 1', 'Speaker 2', etc.";
    
    const textPart = {
        text: "Analyze the provided meeting audio. Provide a concise summary, key highlights, and action items. Additionally, provide a full transcription, identifying each speaker for every line of dialogue.",
    };

    try {
        const response = await ai.models.generateContent({
            model: model,
            contents: { parts: [audioPart, textPart] },
            config: {
                systemInstruction: systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: analysisSchema,
            },
        });
        
        const jsonText = response.text.trim();
        const analysisData = JSON.parse(jsonText);
        
        // Basic validation
        if (
            !analysisData.summary ||
            !Array.isArray(analysisData.transcription)
        ) {
            throw new Error('API response does not match the expected analysis format.');
        }

        return analysisData as MeetingAnalysis;

    } catch (error) {
       throw handleApiError(error);
    }
};
