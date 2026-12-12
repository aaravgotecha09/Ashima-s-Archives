import type { Book } from './types';

/** Reading-journal prompts from templates. Offline and deterministic for a given day. */
export function journalPrompts(opts: { book?: Book | null; mood?: string | null; seed?: number }): string[] {
  const seed = opts.seed ?? 0;
  const pick = <T,>(list: T[], n: number): T => list[(seed + n) % list.length];
  const general = [
    'What is one sentence from today\'s reading that you want to remember, and why?',
    'Which character do you understand best right now, and what do they want?',
    'What surprised you in the last chapter you read?',
    'How did your reading time today make you feel compared to the rest of your day?',
    'If you could ask the author one question after this chapter, what would it be?',
  ];
  const out: string[] = [pick(general, 0)];
  if (opts.book) {
    const t = opts.book.title;
    out.push(pick([
      `What do you hope happens next in "${t}"?`,
      `Who would you recommend "${t}" to, and what would you say?`,
      `Which scene in "${t}" would you most like to see on screen?`,
    ], 1));
    if (opts.book.status === 'finished') out.push(`How did "${t}" change the way you think or feel?`);
  }
  if (opts.mood) {
    const m: Record<string, string> = {
      heartbreaking: 'Which moment made you tear up, and what in your own life did it touch?',
      comforting: 'What about this story feels like a warm blanket for you?',
      thrilling: 'When did your heart rate go up the most, and what caused it?',
      funny: 'Which line made you laugh out loud?',
      thoughtful: 'Which idea are you still thinking about after you closed the book?',
      dark: 'What did the darker parts of the story make you notice about the light?',
      adventurous: 'Where in the story would you most want to travel to yourself?',
      cosy: 'Describe the place you would read this book in, perfectly.',
    };
    if (m[opts.mood]) out.push(m[opts.mood]);
  }
  return out.slice(0, 3);
}
