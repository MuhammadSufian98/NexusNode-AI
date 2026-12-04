"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import { normalizeMathGlyphs } from "@/utils/chatUtils";

/**
 * Strips citation tags and markdown syntax, normalizes Unicode dashes ([\u2010-\u2015] -> -)
 * so Windows SAPI voices never choke, and builds a 1:1 word + sentence plan.
 *
 * @param {string} rawMarkdownText
 */
export function buildSpeechPlan(rawMarkdownText) {
  if (!rawMarkdownText || typeof rawMarkdownText !== "string") {
    return { spokenText: "", renderNodes: [], words: [], sentences: [] };
  }

  const spokenText = normalizeMathGlyphs(rawMarkdownText)
    .replace(/\r\n/g, "\n")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\[(\d+)\]\(#citation-\d+\)/g, "")
    .replace(/【\d+】|\[\d+\]/g, "")
    .replace(/```[\s\S]*?```/g, "\nCode block omitted.\n")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>|]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!spokenText) {
    return { spokenText: "", renderNodes: [], words: [], sentences: [] };
  }

  const renderNodes = [];
  const words = [];
  const wordRegex = /\S+|\s+/g;
  let match;

  while ((match = wordRegex.exec(spokenText)) !== null) {
    const text = match[0];
    const startChar = match.index;
    const endChar = startChar + text.length;
    if (/^\s+$/.test(text)) {
      renderNodes.push({ type: "space", text });
    } else {
      const wordIndex = words.length;
      const token = { type: "word", word: text, startChar, endChar, wordIndex };
      words.push(token);
      renderNodes.push(token);
    }
  }

  const sentences = [];
  const sepRegex = /(?<=[.!?])\s+|\n+/g;
  let cursor = 0;

  const pushChunk = (rawStart, rawEnd) => {
    const rawSlice = spokenText.slice(rawStart, rawEnd);
    const leadingWs = rawSlice.length - rawSlice.trimStart().length;
    const trailingWs = rawSlice.length - rawSlice.trimEnd().length;
    const trimmedStart = rawStart + leadingWs;
    const trimmedEnd = rawEnd - trailingWs;
    if (trimmedEnd <= trimmedStart) return;

    const text = spokenText.slice(trimmedStart, trimmedEnd).trim();
    if (!text) return;

    const firstWord = words.find(
      (w) => w.startChar >= trimmedStart && w.endChar <= trimmedEnd
    );
    if (!firstWord) return;

    let lastWordIdx = firstWord.wordIndex;
    while (
      lastWordIdx + 1 < words.length &&
      words[lastWordIdx + 1].endChar <= trimmedEnd
    ) {
      lastWordIdx += 1;
    }

    sentences.push({
      text,
      baseChar: trimmedStart,
      startWordIdx: firstWord.wordIndex,
      endWordIdx: lastWordIdx,
      charCount: text.length,
    });
  };

  let sepMatch;
  while ((sepMatch = sepRegex.exec(spokenText)) !== null) {
    pushChunk(cursor, sepMatch.index);
    cursor = sepMatch.index + sepMatch[0].length;
  }
  if (cursor < spokenText.length) {
    pushChunk(cursor, spokenText.length);
  }

  return { spokenText, renderNodes, words, sentences };
}

/**
 * Deadlock-free sequential sentence TTS controller with:
 * - 45ms setTimeout break out of Chromium's onend stack
 * - Single-fire advanceOnce guard shared by onend, onerror, and watchdogTimerId
 * - requestAnimationFrame wordFloat glide + intra-sentence onboundary snap
 */
export function useSpeechController() {
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const [activeWordIndex, setActiveWordIndex] = useState(-1);
  const [renderNodes, setRenderNodes] = useState([]);

  const playbackSessionRef = useRef(0);
  const rafIdRef = useRef(null);
  const nextTimerIdRef = useRef(null);
  const watchdogTimerIdRef = useRef(null);
  const endTimerIdRef = useRef(null);
  const learnedCharsPerMsRef = useRef(0.0145);
  const speakSentenceRef = useRef(null);

  const clearAllTimers = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (nextTimerIdRef.current !== null) {
      clearTimeout(nextTimerIdRef.current);
      nextTimerIdRef.current = null;
    }
    if (watchdogTimerIdRef.current !== null) {
      clearTimeout(watchdogTimerIdRef.current);
      watchdogTimerIdRef.current = null;
    }
    if (endTimerIdRef.current !== null) {
      clearTimeout(endTimerIdRef.current);
      endTimerIdRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    playbackSessionRef.current += 1;
    clearAllTimers();
    if (typeof window !== "undefined") {
      window.__activeUtterance = null;
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    }
    setSpeakingMessageId(null);
    setActiveWordIndex(-1);
    setRenderNodes([]);
  }, [clearAllTimers]);

  useEffect(() => {
    return () => {
      playbackSessionRef.current += 1;
      clearAllTimers();
      if (typeof window !== "undefined") {
        window.__activeUtterance = null;
        if (window.speechSynthesis) {
          window.speechSynthesis.cancel();
        }
      }
    };
  }, [clearAllTimers]);

  const speakSentence = useCallback(
    (sessionId, sentenceIdx, plan) => {
      if (playbackSessionRef.current !== sessionId) return;

      const { sentences, words } = plan;
      if (sentenceIdx >= sentences.length) {
        clearAllTimers();
        if (typeof window !== "undefined") {
          window.__activeUtterance = null;
        }
        setActiveWordIndex(words.length);
        endTimerIdRef.current = setTimeout(() => {
          if (playbackSessionRef.current !== sessionId) return;
          setSpeakingMessageId(null);
          setActiveWordIndex(-1);
          setRenderNodes([]);
          endTimerIdRef.current = null;
        }, 200);
        return;
      }

      const sentence = sentences[sentenceIdx];
      const wordCountInSentence = Math.max(
        1,
        sentence.endWordIdx - sentence.startWordIdx + 1
      );
      const avgWordLen = Math.max(3, sentence.charCount / wordCountInSentence);

      let wordFloat = sentence.startWordIdx;
      let lastIntWord = sentence.startWordIdx;
      let sentenceStartTime = performance.now();
      let lastFrameTime = sentenceStartTime;
      let advanced = false;

      setActiveWordIndex(sentence.startWordIdx);

      const u = new SpeechSynthesisUtterance(sentence.text);
      u.rate = 1;
      if (typeof window !== "undefined") {
        window.__activeUtterance = u;
      }

      const startGlide = () => {
        if (playbackSessionRef.current !== sessionId) return;
        sentenceStartTime = performance.now();
        lastFrameTime = sentenceStartTime;

        const tick = (now) => {
          if (playbackSessionRef.current !== sessionId || advanced) return;
          const dt = Math.min(100, Math.max(0, now - lastFrameTime));
          lastFrameTime = now;

          const wordsPerMs = (learnedCharsPerMsRef.current * (u.rate || 1)) / avgWordLen;
          wordFloat = Math.min(sentence.endWordIdx, wordFloat + dt * wordsPerMs);

          const nextIntWord = Math.floor(wordFloat);
          if (nextIntWord > lastIntWord) {
            lastIntWord = nextIntWord;
            setActiveWordIndex(nextIntWord);
          }

          rafIdRef.current = requestAnimationFrame(tick);
        };

        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
        }
        rafIdRef.current = requestAnimationFrame(tick);
      };

      const advanceOnce = (didCompleteNaturally = true) => {
        if (advanced || playbackSessionRef.current !== sessionId) return;
        advanced = true;

        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
        if (watchdogTimerIdRef.current !== null) {
          clearTimeout(watchdogTimerIdRef.current);
          watchdogTimerIdRef.current = null;
        }

        if (didCompleteNaturally) {
          const elapsedMs = performance.now() - sentenceStartTime;
          if (elapsedMs > 250 && sentence.charCount > 8) {
            const measured = Math.min(
              0.026,
              Math.max(0.009, sentence.charCount / elapsedMs)
            );
            learnedCharsPerMsRef.current =
              learnedCharsPerMsRef.current * 0.6 + measured * 0.4;
          }
        }

        // Break out of Chromium's onend call stack to prevent audio queue deadlock
        nextTimerIdRef.current = setTimeout(() => {
          speakSentenceRef.current?.(sessionId, sentenceIdx + 1, plan);
        }, 45);
      };

      u.onstart = () => {
        startGlide();
      };

      u.onboundary = (e) => {
        if (playbackSessionRef.current !== sessionId || advanced) return;
        if (
          (e.name === "word" || e.name === undefined) &&
          typeof e.charIndex === "number" &&
          e.charIndex > 0
        ) {
          const targetGlobalChar = sentence.baseChar + e.charIndex;
          let mappedIdx = sentence.startWordIdx;
          while (
            mappedIdx + 1 <= sentence.endWordIdx &&
            words[mappedIdx + 1] &&
            words[mappedIdx + 1].startChar <= targetGlobalChar
          ) {
            mappedIdx += 1;
          }
          if (mappedIdx > lastIntWord) {
            lastIntWord = mappedIdx;
            wordFloat = Math.max(wordFloat, mappedIdx);
            setActiveWordIndex(mappedIdx);
          }
        }
      };

      u.onend = () => advanceOnce(true);
      u.onerror = () => advanceOnce(false);

      // Watchdog fallback in case Windows SAPI drops onend on headings or dashes
      watchdogTimerIdRef.current = setTimeout(
        () => advanceOnce(false),
        Math.max(3000, sentence.charCount * 120)
      );

      // Start glide immediately as well in case onstart is delayed or omitted
      startGlide();
      window.speechSynthesis.speak(u);
    },
    [clearAllTimers]
  );

  useEffect(() => {
    speakSentenceRef.current = speakSentence;
  }, [speakSentence]);

  const toggleMessageSpeech = useCallback(
    (messageId, rawText) => {
      if (typeof window === "undefined" || !window.speechSynthesis) {
        toast.error("Text-to-Speech is not supported in this browser.");
        return;
      }

      if (speakingMessageId === messageId) {
        stopSpeaking();
        return;
      }

      const plan = buildSpeechPlan(rawText);
      if (!plan.spokenText || plan.sentences.length === 0) return;

      playbackSessionRef.current += 1;
      const sessionId = playbackSessionRef.current;
      clearAllTimers();
      window.speechSynthesis.cancel();

      setSpeakingMessageId(messageId);
      setRenderNodes(plan.renderNodes);
      setActiveWordIndex(0);

      // Slight delay after cancel() avoids Chromium cancelling the new utterance
      nextTimerIdRef.current = setTimeout(() => {
        speakSentence(sessionId, 0, plan);
      }, 30);
    },
    [speakingMessageId, stopSpeaking, clearAllTimers, speakSentence]
  );

  return {
    speakingMessageId,
    activeWordIndex,
    speechRenderNodes: renderNodes,
    toggleMessageSpeech,
    stopSpeaking,
  };
}

export default useSpeechController;
