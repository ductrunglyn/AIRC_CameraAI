export function formatMatchPreview(text: string, keyword: string): string {
    if (!text || !keyword) return text;
    text = String(text || '');
    keyword = String(keyword || '');
    const safeKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const words = text.trim().split(/\s+/);
    const joined = words.join(' ');
    const lowered = joined.toLowerCase();
    const loweredKeyword = keyword.toLowerCase();
    const matchStart = lowered.indexOf(loweredKeyword);

    if (matchStart === -1) {
        // No match — return only first 5 words
        return words.slice(0, 5).join(' ') + (words.length > 5 ? ' ...' : '');
    }

    // Convert character index to word index
    let matchWordIndex = -1;
    let charCount = 0;
    for (let i = 0; i < words.length; i++) {
        charCount += words[i].length + 1; // +1 for space
        if (charCount > matchStart) {
            matchWordIndex = i;
            break;
        }
    }

    const firstWords = words.slice(0, 5).join(' ');
    const before = words.slice(Math.max(0, matchWordIndex - 3), matchWordIndex).join(' ');
    const matchRegex = new RegExp(safeKeyword, 'i');
    const highlightedText = joined.replace(matchRegex, '<strong>$&</strong>');
    const wordsWithHighlight = highlightedText.trim().split(/\s+/);

    const keywordWordCount = keyword.trim().split(/\s+/).length;

    const after = wordsWithHighlight.slice(matchWordIndex + 1, matchWordIndex + keywordWordCount + 4).join(' ');
    const highlightedMatch = wordsWithHighlight[matchWordIndex]; // this now includes <strong> if match is within
    const context = `${before} ${highlightedMatch} ${after}`.trim();

    const showTrailingDots = matchWordIndex + 3 < words.length;

    const result =
        matchWordIndex < 5 ? firstWords.replace(matchRegex, '<strong>$&</strong>') + (words.length <= 8 ? words.slice(5, 8).join(' ') : ` ${words.slice(5, 8).join(' ')} ...`) : `${firstWords} ... ${context}${showTrailingDots ? ' ...' : ''}`;

    return result;
}
