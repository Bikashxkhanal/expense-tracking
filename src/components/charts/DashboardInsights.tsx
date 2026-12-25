'use client';

import * as React from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/Primitives';
import { useApp, type ClientCategory } from '@/components/Providers';
import { formatNPR } from '@/lib/money';
import { formatBs, formatDigits } from '@/lib/bsDate';
import { groupSmallDistributionRows } from '@/lib/distribution';

export interface WeeklyComparisonData {
  weeks: { weekStart: { bs: {y:number;m:number;d:number}; ad:string }; weekEnd: { bs:{y:number;m:number;d:number}; ad:string }; totalSpent:number; perDay:number[]; categories:Record<string,number>; toDate?:{totalSpent:number;perDay:number[];categories:Record<string,number>} }[];
}
export interface DistributionData {
  range: 'lastWeek'|'thisWeek'|'lastMonth'|'thisMonth';
  start:{bs:{y:number;m:number;d:number};ad:string}; end:{bs:{y:number;m:number;d:number};ad:string}; total:number;
  categories:{categoryId:string|null;spent:number;count:number;percent:number}[];
}

export function DashboardInsights({ weekly, weekLoading, weekError, retryWeekly, distributions, distributionLoading, distributionError, retryDistribution, categories, onSelectCategory }: {
  weekly?:WeeklyComparisonData; weekLoading:boolean; weekError:boolean; retryWeekly:()=>void;
  distributions:Partial<Record<DistributionData['range'],DistributionData>>; distributionLoading:boolean; distributionError:boolean; retryDistribution:()=>void;
  categories:ClientCategory[]; onSelectCategory:(id:string, period:DistributionData)=>void;
}) {
  const { prefs, t, getCategoryLabel } = useApp();
  const [weekRange,setWeekRange]=React.useState<'lastWeek'|'thisWeek'>('lastWeek');
  const [monthRange,setMonthRange]=React.useState<'lastMonth'|'thisMonth'>('lastMonth');
  const [barView,setBarView]=React.useState(false);
  const [selectedWeek,setSelectedWeek]=React.useState<number|undefined>();
  const opts={symbol:prefs.currencySymbol,numerals:prefs.numerals,language:prefs.language};
  const weeks=weekly?.weeks??[];
  const current=weeks.at(-1); const previous=weeks.at(-2);
  const selectedIndex=selectedWeek??Math.max(0,weeks.length-1);
  const selected=weeks[selectedIndex]; const selectedPrevious=weeks[selectedIndex-1];
  const elapsed=current?.toDate?.perDay.length??7;
  const fairPrevious=previous?.perDay.slice(0,elapsed).reduce((a,b)=>a+b,0)??0;
  const currentTotal=current?.toDate?.totalSpent??current?.totalSpent??0;
  const change=currentTotal-fairPrevious;
  const changePercent=fairPrevious?Math.round(change/fairPrevious*100):null;
  const catMap=new Map(categories.map(c=>[c._id,c]));
  const movements=categories.map(c=>({id:c._id,delta:(selected?.toDate?.categories[c._id]??selected?.categories[c._id]??0)-(selectedPrevious?.categories[c._id]??0)}));
  const biggestIncrease=movements.filter(x=>x.delta>0).sort((a,b)=>b.delta-a.delta)[0]?.id;
  const biggestDecrease=movements.filter(x=>x.delta<0).sort((a,b)=>a.delta-b.delta)[0]?.id;

  const renderDistribution=(range:'lastWeek'|'thisWeek'|'lastMonth'|'thisMonth', setRange:(v:'lastWeek'|'thisWeek'|'lastMonth'|'thisMonth')=>void, data?:DistributionData)=>{
    const rows=(data?.categories??[]).map(row=>({...row,name:row.categoryId?getCategoryLabel(catMap.get(row.categoryId)):t.dashboard.other,color:catMap.get(row.categoryId??'')?.color??'var(--chart-axis)'}));
    const visible=groupSmallDistributionRows(rows,3,t.dashboard.other);
    const top=[...rows].sort((a,b)=>b.spent-a.spent).slice(0,3);
    return <Card key={range.endsWith('Week')?'week':'month'} className="min-w-0"><CardHeader className="gap-2"><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle>{range.endsWith('Week')?t.dashboard.lastWeek:t.dashboard.lastMonth}</CardTitle><div className="flex rounded-xl border border-border p-0.5"><button className="min-h-10 rounded-lg px-2 text-xs aria-pressed:bg-accent-soft" aria-pressed={range.startsWith('last')} onClick={()=>setRange(range.endsWith('Week')?'lastWeek':'lastMonth')}>{t.dashboard.last}</button><button className="min-h-10 rounded-lg px-2 text-xs" aria-pressed={range.startsWith('this')} onClick={()=>setRange(range.endsWith('Week')?'thisWeek':'thisMonth')}>{t.dashboard.this}</button></div></div><CardDescription>{t.dashboard.categoryDistribution}</CardDescription></CardHeader><CardContent>
      {distributionLoading?<Skeleton className="h-64 w-full"/>:distributionError?<button className="min-h-11 text-sm text-danger underline" onClick={retryDistribution}>{t.app.retry}</button>:!data||!data.total?<EmptyState title={t.dashboard.noSpendingInRange}/>:<>
        <div className="mb-3 flex justify-end"><button className="min-h-10 rounded-lg border border-border px-3 text-xs" onClick={()=>setBarView(x=>!x)}>{barView?t.dashboard.donutView:t.dashboard.barView}</button></div>
        {barView?<div className="space-y-2">{visible.map(row=><button key={row.categoryId??'other'} onClick={()=>row.categoryId&&data&&onSelectCategory(row.categoryId,data)} className="flex w-full min-h-11 items-center gap-2 text-left"><span className="w-20 truncate text-xs">{row.name}</span><span className="h-3 flex-1 overflow-hidden rounded-full bg-surface-elevated"><span className="block h-full rounded-full" style={{width:`${row.percent}%`,background:row.color}}/></span><span className="w-20 text-right text-xs tabular-nums money-value">{formatNPR(row.spent,{...opts,compact:true})} · {formatDigits(row.percent.toFixed(0),prefs.numerals)}%</span></button>)}</div>:<div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div className="relative h-52 min-w-0" role="img" aria-label={t.dashboard.categoryDistribution}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={visible} dataKey="spent" nameKey="name" innerRadius={55} outerRadius={78} paddingAngle={2} onClick={(entry)=>entry.categoryId&&data&&onSelectCategory(entry.categoryId,data)}>{visible.map((row,i)=><Cell key={row.categoryId??i} fill={row.color} cursor="pointer"/>)}</Pie><Tooltip formatter={(value)=>formatNPR(Number(value),opts)}/></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-[10px] text-muted">{t.dashboard.total}</span><b className="money-value max-w-[110px] truncate text-xs">{formatNPR(data.total,{...opts,compact:true})}</b></div></div><ul className="min-w-0 space-y-1 overflow-y-auto">{visible.map(row=><li key={row.categoryId??'other'}><button onClick={()=>row.categoryId&&data&&onSelectCategory(row.categoryId,data)} className="flex min-h-10 w-full min-w-0 items-center gap-2 text-left text-xs"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background:row.color}}/><span className="min-w-0 flex-1 truncate">{row.name}</span><span className="money-value shrink-0 tabular-nums">{formatNPR(row.spent,{...opts,compact:true,showSymbol:false})} · {formatDigits(row.percent.toFixed(0),prefs.numerals)}%</span></button></li>)}</ul></div>}
        <p className="mt-3 text-xs text-muted">{t.dashboard.topThree}: {top.length?top.map(x=>`${x.name} (${formatNPR(x.spent,{...opts,compact:true})})`).join(' · '):'—'}</p>
      </>}</CardContent></Card>;
  };

  return <div className="space-y-5 min-w-0">
    <Card><CardHeader><CardTitle>{t.dashboard.weeklyComparison}</CardTitle><CardDescription>{t.dashboard.fairWeekNote}</CardDescription></CardHeader><CardContent>
      {weekLoading?<Skeleton className="h-72 w-full"/>:weekError?<button className="min-h-11 text-sm text-danger underline" onClick={retryWeekly}>{t.app.retry}</button>:weeks.length<2?<EmptyState title={t.dashboard.noWeeklyData}/>:<>
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2"><div className="rounded-xl bg-surface-elevated p-3"><span className="text-xs text-muted">{t.dashboard.thisWeek}</span><p className="money-value mt-1 font-semibold tabular-nums">{formatNPR(currentTotal,opts)}</p></div><div className="rounded-xl bg-surface-elevated p-3"><span className="text-xs text-muted">{t.dashboard.lastWeekSameDays}</span><p className="money-value mt-1 font-semibold tabular-nums">{formatNPR(fairPrevious,opts)}</p><p className={change>0?'text-xs text-danger':'text-xs text-success'}>{change===0?'—':`${change>0?'↑':'↓'} ${formatNPR(change,{...opts,signed:true})} · ${changePercent===null?t.dashboard.new:`${formatDigits(changePercent,prefs.numerals)}%`}`}</p></div></div>
        <div className="h-60 w-full min-w-0 overflow-hidden"><ResponsiveContainer width="100%" height="100%"><BarChart data={weeks.map((w,i)=>({label:formatBs(w.weekStart.bs,{style:'short',numerals:prefs.numerals,language:prefs.language}),amount:i===weeks.length-1?(w.toDate?.totalSpent??w.totalSpent):w.totalSpent,index:i}))}><CartesianGrid stroke="var(--chart-grid)" vertical={false}/><XAxis dataKey="label" interval={1} tick={{fontSize:10,fill:'var(--chart-axis)'}}/><YAxis width={55} tickFormatter={v=>formatNPR(Number(v),{...opts,compact:true,showSymbol:false})} tick={{fontSize:10,fill:'var(--chart-axis)'}}/><Tooltip formatter={v=>formatNPR(Number(v),opts)}/><Bar dataKey="amount">{weeks.map((w,i)=><Cell key={i} onClick={()=>setSelectedWeek(i)} tabIndex={0} role="button" aria-label={`${formatBs(w.weekStart.bs,{style:'short',numerals:prefs.numerals,language:prefs.language})}: ${formatNPR(w.totalSpent,opts)}`} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelectedWeek(i);}}} fill={selectedWeek===i||selectedWeek===undefined&&i===weeks.length-1?'var(--accent)':'var(--chart-axis)'} cursor="pointer"/>)}</Bar></BarChart></ResponsiveContainer></div>
        <h3 className="mt-4 text-sm font-medium">{t.dashboard.weekdayComparison}</h3><div className="h-52 w-full min-w-0 overflow-hidden"><ResponsiveContainer width="100%" height="100%"><BarChart data={(selected?.perDay??[]).map((v,i)=>({day:t.dashboard.weekdays[i],current:v,previous:selectedPrevious?.perDay[i]??0}))}><CartesianGrid stroke="var(--chart-grid)" vertical={false}/><XAxis dataKey="day" interval={1} tick={{fontSize:10,fill:'var(--chart-axis)'}}/><YAxis width={50} tickFormatter={v=>formatNPR(Number(v),{...opts,compact:true,showSymbol:false})} tick={{fontSize:10,fill:'var(--chart-axis)'}}/><Tooltip formatter={v=>formatNPR(Number(v),opts)}/><Legend wrapperStyle={{fontSize:11}}/><Bar dataKey="previous" name={t.dashboard.lastWeek} fill="var(--chart-axis)"/><Bar dataKey="current" name={t.dashboard.thisWeek} fill="var(--accent)"/></BarChart></ResponsiveContainer></div>
        <h3 className="mt-4 text-sm font-medium">{t.dashboard.categoryMovement}</h3><div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">{biggestIncrease&&<span>{t.dashboard.biggestIncrease}: {getCategoryLabel(catMap.get(biggestIncrease))}</span>}{biggestDecrease&&<span>{t.dashboard.biggestDecrease}: {getCategoryLabel(catMap.get(biggestDecrease))}</span>}</div><div className="mt-2 max-h-56 overflow-auto"><table className="w-full min-w-[420px] text-xs"><thead><tr className="text-left text-muted"><th className="py-2">{t.transactions.category}</th><th>{t.dashboard.thisWeek}</th><th>{t.dashboard.lastWeek}</th><th>{t.dashboard.change}</th></tr></thead><tbody>{categories.map(c=>{const now=selected?.toDate?.categories[c._id]??selected?.categories[c._id]??0;const before=selectedPrevious?.categories[c._id]??0;const delta=now-before;const highlight=c._id===biggestIncrease?'bg-danger-soft/50':c._id===biggestDecrease?'bg-success-soft/50':'';return <tr key={c._id} className={`border-t border-border ${highlight}`}><td className="max-w-32 truncate py-2">{getCategoryLabel(c)}</td><td className="money-value">{formatNPR(now,opts)}</td><td className="money-value">{formatNPR(before,opts)}</td><td className={delta>0?'text-danger':'text-success'}>{before===0&&now>0?t.dashboard.new:formatNPR(delta,{...opts,signed:true})}</td></tr>})}</tbody></table></div>
      </>}</CardContent></Card>
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">{renderDistribution(weekRange,v=>setWeekRange(v as 'lastWeek'|'thisWeek'),distributions[weekRange])}{renderDistribution(monthRange,v=>setMonthRange(v as 'lastMonth'|'thisMonth'),distributions[monthRange])}</div>
  </div>;
}
