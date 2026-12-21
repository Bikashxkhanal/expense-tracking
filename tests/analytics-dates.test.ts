import { describe, expect, it } from 'vitest';
import { addBsDays, daysInBsMonth, getBsWeekday } from '@/lib/bsDate';
import { getDistributionBsRange, getWeekBounds } from '@/services/analytics';

describe('weekly and distribution BS ranges', () => {
  it.each([
    ['sunday',0],['monday',1],['saturday',6],
  ] as const)('starts each week on %s', (preference, weekday) => {
    const bounds=getWeekBounds({y:2082,m:1,d:1},preference);
    expect(getBsWeekday(bounds.start)).toBe(weekday);
    expect(addBsDays(bounds.start,6)).toEqual(bounds.end);
  });

  it('handles a prior BS month across the Chaitra to Baisakh rollover', () => {
    expect(getDistributionBsRange({y:2082,m:1,d:2},'lastMonth','sunday')).toEqual({start:{y:2081,m:12,d:1},end:{y:2081,m:12,d:31}});
  });

  it('returns full previous weeks that span BS month boundaries', () => {
    const ranges=[] as ReturnType<typeof getWeekBounds>[];
    for(let y=2081;y<=2082;y++) for(let m=1;m<=12;m++) for(let d=1;d<=daysInBsMonth(y,m);d++) ranges.push(getWeekBounds({y,m,d},'monday'));
    const range=ranges.find(r=>r.start.m!==r.end.m||r.start.y!==r.end.y)!;
    expect(getBsWeekday(range.start)).toBe(1);
    expect(addBsDays(range.start,6)).toEqual(range.end);
  });

  it('supports weeks that cross a BS year boundary', () => {
    const ranges=[] as ReturnType<typeof getWeekBounds>[];
    for(const [y,m] of [[2081,12],[2082,1]] as const) for(let d=1;d<=daysInBsMonth(y,m);d++) ranges.push(getWeekBounds({y,m,d},'saturday'));
    const range=ranges.find(r=>r.start.y!==r.end.y)!;
    expect(range.start.y).toBe(2081);
    expect(range.end.y).toBe(2082);
    expect(addBsDays(range.start,6)).toEqual(range.end);
  });
});
