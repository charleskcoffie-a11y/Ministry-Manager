import { supabase } from '../supabaseClient';

const PAGE_SIZE = 1000;

/** Reads every row of a table, past the server's 1,000-row limit per request. */
export const fetchAllRows = async <T>(table: string, orderBy = 'id'): Promise<T[]> => {
  const rows: T[] = [];

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order(orderBy, { ascending: true })
      .range(rows.length, rows.length + PAGE_SIZE - 1);

    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
};
