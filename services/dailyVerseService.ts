
import { supabase } from '../supabaseClient';
import { DailyVerse } from '../types';
import { DailyVersePlan } from '../utils/dailyVersePlan';

// The reading plan's passages come with the app, so they show in full without a connection.
const getBundledText = async (reference: string): Promise<string | undefined> => {
  const { default: texts } = await import('../data/readingTexts.json');
  return (texts as Record<string, string>)[reference];
};

/** The full text of a passage and its translation, or null when it cannot be found. */
export const getScriptureText = async (reference: string): Promise<{ text: string; translation: string } | null> => {
  const verse = await getVerseByReference(reference);
  return verse.id.startsWith('local-fallback') ? null : { text: verse.text, translation: verse.translation };
};

export const getVerseByReference = async (reference: string): Promise<DailyVerse> => {
  // First, check if verse exists in Supabase
  const { data, error } = await supabase
    .from('daily_verses')
    .select('*')
    .eq('reference', reference)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Error fetching verse:", error);
  }

  const bundled = await getBundledText(reference);
  // NET rows were saved automatically; any other translation was chosen by the person.
  if (bundled && (!data?.text || data.translation === 'NET')) {
    return {
      id: data?.id || `plan-${reference}`,
      reference,
      translation: 'BSB',
      text: bundled,
      image_url: data?.image_url || null,
    } as DailyVerse;
  }

  if (data && data.text) {
    // Return verse from database if it has text
    return data as DailyVerse;
  }

  // If not in database or no text, try to fetch from Bible API
  try {
    // Using Bible API (labs.bible.org/api)
    // Normalize em-dashes and en-dashes to hyphens for API compatibility
    const cleanRef = reference.trim().replace(/[\u2013\u2014]/g, '-');
    const response = await fetch(`https://labs.bible.org/api/?passage=${encodeURIComponent(cleanRef)}&type=json`);
    
    if (response.ok) {
      const apiData = await response.json();
      
      if (apiData && apiData.length > 0) {
        // Combine all verses if multiple verses returned
        const verseText = apiData.map((v: any) => v.text).join(' ').replace(/<[^>]+>/g, '');
        
        // Save to Supabase for future use
        const verseData: DailyVerse = {
          id: data?.id || `api-${Date.now()}`,
          reference: reference,
          translation: 'NET',
          text: verseText,
          image_url: data?.image_url || null
        };
        
        // Try to save to database (don't wait for it)
        if (!data) {
          supabase.from('daily_verses').insert({
            reference: reference,
            translation: 'NET',
            text: verseText
          }).then(() => console.log('Verse saved to database'));
        }
        
        return verseData;
      }
    }
  } catch (apiError) {
    console.error("Error fetching from Bible API:", apiError);
  }

  // Fallback if API fails or verse not found
  return {
    id: data?.id || `local-fallback-${Date.now()}`,
    reference: reference,
    translation: 'NLT',
    text: `[${reference}] - Text not available. Please check the reference or add manually.`,
    image_url: data?.image_url || null
  };
};

export const getTodayVerse = (date = new Date()): Promise<DailyVerse> =>
  getVerseByReference(DailyVersePlan.verseForDate(date));
