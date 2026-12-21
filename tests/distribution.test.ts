import { describe, expect, it } from 'vitest';
import { groupSmallDistributionRows } from '@/lib/distribution';

describe('small category grouping',()=>{
  it('groups categories below three percent and preserves amount, count, and percent',()=>{
    const result=groupSmallDistributionRows([
      {categoryId:'a',spent:900,count:2,percent:90,name:'Food',color:'#f00'},
      {categoryId:'b',spent:20,count:1,percent:2,name:'Other small 1',color:'#0f0'},
      {categoryId:'c',spent:80,count:3,percent:8,name:'Transport',color:'#00f'},
    ]);
    expect(result).toHaveLength(3);
    expect(result.at(-1)).toMatchObject({categoryId:null,spent:20,count:1,percent:2,name:'Other'});
  });
});
