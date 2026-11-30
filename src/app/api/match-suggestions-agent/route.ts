/**
 * @file src/app/api/match-suggestions-agent/route.ts
 * @description An alternative matching approach using an LLM agent to intelligently select the best suggestion for a given input.
 * @author Thomas J McLeish
 * @copyright (c) 2026 Thomas J McLeish
 * @license MIT
 *
 * @see Key Concepts: Agentic Reasoning, Classification, JSON Output Mode
 */

import { NextRequest, NextResponse } from 'next/server';
import { createOpenAIClient, callWithFallback, AGENTS } from '@/lib/models';
import { rejectDisallowed } from '@/lib/request-guards';
import { chars, describeError, msSince } from '@/lib/log-safe';

/**
 * Uses an LLM agent to semantically match user chat input to specific suggestions.
 * More accurate but slower than vector similarity.
 * 
 * @param {NextRequest} req - The JSON request containing `{ chatInput: string, suggestions: string[], model?: string }`.
 * @returns {Promise<NextResponse>} JSON response with `{ matchedSuggestions: { index: number, score: number }[], usedModel: string }`.
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const rejected = rejectDisallowed(body, 'chat');
        if (rejected) return rejected;
        const { chatInput, suggestions, model, systemInstruction } = body;

        if (!chatInput || !suggestions || suggestions.length === 0) {
            return NextResponse.json({ matchedSuggestions: [] });
        }

        const apiKey = process.env.OPENROUTER_API_KEY;
        if (!apiKey) {
            // Return empty matches if no API key
            return NextResponse.json({ matchedSuggestions: [] });
        }

        const systemPrompt = AGENTS.MATCH_SUGGESTIONS.systemInstruction;

        const userPrompt = `Chat Message: "${chatInput}"

Suggestions:
${suggestions.map((s: string, i: number) => `${i}. ${s}`).join('\n')}

Return a JSON array of matched indices.`;

        const openai = createOpenAIClient();

        const agent = { ...AGENTS.MATCH_SUGGESTIONS };
        if (model) agent.primary = model;
        if (systemInstruction) agent.systemInstruction = systemInstruction; // Override default

        const started = Date.now();
        const result = await callWithFallback(
            openai,
            [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ],
            agent
        );
        const ms = msSince(started);

        // Parse the JSON response
        let matchedSuggestions: { index: number; score: number }[] = [];
        try {
            // Extract JSON array from response
            const jsonMatch = result.content.match(/\[[\s\S]*\]/);
            if (jsonMatch) {
                matchedSuggestions = JSON.parse(jsonMatch[0]);
            }
        } catch (parseError) {
            console.error("Failed to parse agent response:", describeError(parseError));
        }

        // Counts and sizes, not the texts: the chat, the suggestions and the reply are the writer's (src/lib/log-safe.ts).
        console.log("--- Match Suggestions Agent ---", {
            model: result.usedModel,
            chatChars: chars(chatInput),
            suggestions: suggestions.length,
            replyChars: result.content.length,
            matched: Array.isArray(matchedSuggestions) ? matchedSuggestions.length : 0,
            ms,
        });

        return NextResponse.json({ matchedSuggestions, usedModel: result.usedModel });

    } catch (error) {
        console.error("Error matching suggestions with agent:", describeError(error));
        return NextResponse.json({ error: "Failed to match suggestions" }, { status: 500 });
    }
}
