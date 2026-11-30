/**
 * @file src/app/api/detect-image/route.ts
 * @description API route that uses an AI agent to determine if the user's rough notes contain a request for an image or illustration.
 * @author Thomas J McLeish
 * @copyright (c) 2026 Thomas J McLeish
 * @license MIT
 *
 * @see Key Concepts: AI Classification, Helper Agents, Image Detection
 */

import { NextRequest, NextResponse } from "next/server";
import { createOpenAIClient, callWithFallback, AGENTS } from '@/lib/models';
import { rejectDisallowed } from '@/lib/request-guards';
import { describeError, msSince } from '@/lib/log-safe';

/**
 * Detects if the user's message contains a request for an image or illustration.
 * 
 * @param {NextRequest} req - The JSON request containing `{ message: string, model?: string }`.
 * @returns {Promise<NextResponse>} JSON response with `{ imageSubject: string | null, usedModel: string }`.
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const rejected = rejectDisallowed(body, 'chat');
        if (rejected) return rejected;
        const { message, model, systemInstruction } = body;

        if (!message || typeof message !== "string") {
            return NextResponse.json(
                { error: "Message is required" },
                { status: 400 }
            );
        }

        const openai = createOpenAIClient();

        const agent = { ...AGENTS.DETECT_IMAGE_REQUEST };
        if (model) agent.primary = model;
        if (systemInstruction) agent.systemInstruction = systemInstruction; // Override default

        const started = Date.now();
        const response = await callWithFallback(
            openai,
            [
                { role: "system", content: agent.systemInstruction },
                { role: "user", content: message }
            ],
            agent
        );

        const imageSubject = response.content.trim();

        // Sizes only: the message and the subject drawn from it are the writer's (src/lib/log-safe.ts).
        console.log("--- DETECT_IMAGE_REQUEST Agent Output ---", {
            model: response.usedModel,
            messageChars: message.length,
            subjectChars: imageSubject.length,
            ms: msSince(started),
        });

        return NextResponse.json({
            imageSubject: imageSubject || null,
            usedModel: response.usedModel
        });

    } catch (error: unknown) {
        console.error("Detect Image Request Error:", describeError(error));
        const errorMessage = error instanceof Error ? error.message : "Failed to detect image request";
        return NextResponse.json(
            { error: errorMessage },
            { status: 500 }
        );
    }
}
