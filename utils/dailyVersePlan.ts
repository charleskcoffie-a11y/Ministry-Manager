export class DailyVersePlan {
  // A simple plan of verse references for the year.
  static readonly yearlyVerseRefs = [
    'Psalm 1:1-3',
    'Proverbs 3:5-6',
    'John 1:1-5',
    'Philippians 4:6-7',
    'Romans 8:28',
    'Isaiah 40:31',
    'John 1:25',
    'Joshua 1:9',
    'Matthew 11:28-30',
    'Ephesians 3:20-21',
    '1 Corinthians 13:4-7',
    'Psalm 23:1-4',
    'John 3:16',
    'Romans 12:1-2',
    'Galatians 5:22-23',
    'Hebrews 12:1-2',
    'James 1:2-5',
    '1 Peter 5:7',
    'Colossians 3:12-17',
    'Psalm 91:1-4'
  ];

  /**
   * Get the verse reference for a given date.
   */
  static verseForDate(date: Date): string {
    const target = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const start = Date.UTC(2026, 0, 1);
    const diffDays = (target - start) / 86_400_000;

    if (diffDays <= 0) {
      return this.yearlyVerseRefs[0];
    }

    const index = diffDays % this.yearlyVerseRefs.length;
    return this.yearlyVerseRefs[index];
  }

  static localDateKey(date = new Date()): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  /**
   * Convenience: get today's verse reference.
   */
  static verseForToday(): string {
    return this.verseForDate(new Date());
  }
}
