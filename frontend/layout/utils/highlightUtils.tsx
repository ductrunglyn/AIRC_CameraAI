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

    // Find the word index where match starts and ends
    let matchWordStart = -1;
    let matchWordEnd = -1;
    let charCount = 0;
    for (let i = 0; i < words.length; i++) {
        if (matchWordStart === -1 && charCount + words[i].length > matchStart) {
            matchWordStart = i;
        }
        if (matchWordEnd === -1 && charCount + words[i].length >= matchStart + keyword.length) {
            matchWordEnd = i;
            break;
        }
        charCount += words[i].length + 1; // +1 for space
    }
    if (matchWordEnd === -1) matchWordEnd = words.length - 1;

    // Compute context
    const beforeIdx = Math.max(0, matchWordStart - 3);
    const afterIdx = Math.min(words.length, matchWordEnd + 4); // 3 words after match

    // Highlight the matched phrase
    const matchRegex = new RegExp(safeKeyword, 'i');
    const contextWords = words.slice(beforeIdx, afterIdx);
    const contextJoined = contextWords.join(' ');
    const contextHighlighted = contextJoined.replace(matchRegex, '<strong>$&</strong>');

    // Add ellipsis if context doesn't start at 0 or end at last word
    const prefix = beforeIdx > 0 ? '... ' : '';
    const suffix = afterIdx < words.length ? ' ...' : '';

    return `${prefix}${contextHighlighted}${suffix}`;
}

