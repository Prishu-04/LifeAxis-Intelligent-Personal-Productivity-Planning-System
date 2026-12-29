import type { EntityMap } from './entities';

export function attendanceSummary(rows:readonly EntityMap['attendance'][]) {
  const counted=rows.filter(row=>!row.deleted_at&&row.status!=='excused');
  const present=counted.filter(row=>row.status==='present').length;
  return {present,total:counted.length,percent:counted.length?Math.round(present/counted.length*100):null};
}
