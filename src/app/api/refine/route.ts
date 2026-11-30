/**
 * @file src/app/api/refine/route.ts
 * @description Handles iterative improvements to the draft. Takes user feedback and modifies the generated text while preserving context.
 * @author Thomas J McLeish
 * @copyright (c) 2026 Thomas J McLeish
 * @license MIT
 *
 * @see Key Concepts: Iterative Generation, Context Management, Feedback Loops
 */

import { NextRequest, NextResponse } from "next/server";
import { createOpenAIClient, callWithFallback, AGENTS } from '@/lib/models';
import { rejectDisallowed } from '@/lib/request-guards';
import { describeError, msSince } from '@/lib/log-safe';

/**
 * Iteratively refines the rough notes based on user chat instructions.
 * Can also detect implicit tone changes within the chat message.
 * 
 * @param {NextRequest} req - The JSON request containing `{ roughNotes, instructions, conversationHistory, model, existingTones }`.
 * @returns {Promise<NextResponse>} JSON response with `{ text: string, usedModel: string, detectedTone?: string }`.
 */
export async function POST(req: NextRequest) {
    console.log("POST /api/refine called");
    try {
        const body = await req.json();
        const rejected = rejectDisallowed(body, 'chat');
        if (rejected) return rejected;
        const { roughNotes, instructions, conversationHistory, model, currentTone, existingTones, systemInstruction } = body;

        if (!roughNotes || typeof roughNotes !== 'string' || roughNotes.trim().length === 0) {
            return NextResponse.json({ error: "Rough notes are required" }, { status: 400 });
        }

        if (!instructions || typeof instructions !== 'string' || instructions.trim().length === 0) {
            return NextResponse.json({ error: "Instructions are required" }, { status: 400 });
        }

        // Detect tone change requests using agent
        let detectedTone: string | null = null;
        try {
            const toneResponse = await fetch(`${req.nextUrl.origin}/api/detect-tone`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    message: instructions,
                    existingTones: existingTones || [],
                    model: model // Use same model as refine for consistency
                }),
            });
            const toneData = await toneResponse.json();
            if (toneData.tone) {
                detectedTone = toneData.tone;
            }
        } catch (error) {
            console.error("Failed to detect tone:", describeError(error));
        }

        // Format conversation history if available
        let historyContext = "";
        if (conversationHistory && Array.isArray(conversationHistory) && conversationHistory.length > 0) {
            historyContext = "\n\nPREVIOUS CONVERSATION:\n" + conversationHistory
                .filter((msg: { role: string }) => msg.role === 'user') // Only include user requests to avoid noise
                .map((msg: { text: string }) => `- User: ${msg.text}`)
                .join("\n");
        }

        const fullPrompt = `
CURRENT ROUGH NOTES:
${roughNotes}
${historyContext}

LATEST USER FEEDBACK/REQUEST:
${instructions}
    `;

        // Sizes only: the notes and the chat are the writer's, and the logs are not (src/lib/log-safe.ts).
        console.log("Refining with OpenRouter model:", model, {
            notesChars: roughNotes.length,
            instructionChars: instructions.length,
            historyMessages: Array.isArray(conversationHistory) ? conversationHistory.length : 0,
        });

        const openai = createOpenAIClient();

        const agent = { ...AGENTS.REFINE };
        if (model) agent.primary = model;
        if (systemInstruction) agent.systemInstruction = systemInstruction; // Override default

        try {
            const started = Date.now();
            const response = await callWithFallback(
                openai,
                [
                    { role: "system", content: agent.systemInstruction },
                    { role: "user", content: fullPrompt }
                ],
                agent
            );

            console.log("--- REFINE Agent Output ---", {
                model: response.usedModel,
                notesChars: response.content.length,
                toneDetected: Boolean(detectedTone),
                ms: msSince(started),
            });

            return NextResponse.json({
                text: response.content,
                usedModel: response.usedModel,
                detectedTone: detectedTone
            });

        } catch (err: unknown) {
            console.error("OpenRouter API Error:", describeError(err));
            const errorMessage = err instanceof Error ? err.message : "Failed to refine content";
            return NextResponse.json({ error: errorMessage }, { status: 500 });
        }
    } catch (error) {
        console.error("Refine Request Error:", describeError(error));
        const errorMessage = error instanceof Error ? error.message : "Failed to process request.";
        return NextResponse.json({ error: errorMessage }, { status: 500 });
    }
}
