// Absolute coordinates on a 24-unit grid, shared by the two export renderers.
type Segment = ['m' | 'l' | 'c', number[]];
export const devotionIcons: Record<'Reflection' | 'Prayer', Segment[]> = {
  Reflection: [
    ['m', [9, 17]], ['c', [9, 14, 5, 13, 5, 9]], ['c', [5, 0, 19, 0, 19, 9]],
    ['c', [19, 13, 15, 14, 15, 17]], ['l', [9, 17]],
    ['m', [9, 20]], ['l', [15, 20]], ['m', [11, 23]], ['l', [13, 23]],
  ],
  Prayer: [
    ['m', [12, 21]], ['c', [10, 19, 2, 14, 2, 8]], ['c', [2, 2, 9, 1, 12, 6]],
    ['c', [15, 1, 22, 2, 22, 8]], ['c', [22, 14, 14, 19, 12, 21]],
  ],
};
