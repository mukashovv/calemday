export const months = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
export const pad = n => String(n).padStart(2,'0');
export const key = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
export const parse = s => { const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d,12); };
export function windowMonths(year, month, minimal=false) { return Array.from({length:minimal?1:5},(_,i)=>new Date(year,month+i-(minimal?0:2),1,12)); }
export function occurs(event,date) {
  if(date<event.date || (event.until && date>event.until)) return false;
  if(event.repeat==='none') return date===event.date;
  const a=parse(event.date), b=parse(date);
  if(event.repeat==='daily') return true;
  if(event.repeat==='weekly') return a.getDay()===b.getDay();
  if(event.repeat==='monthly') return a.getDate()===b.getDate();
  if(event.repeat==='yearly') return a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
  return false;
}
export function validate(e) {
  if(!e.title.trim() || e.title.length>200) throw Error('Введите название до 200 символов.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || key(parse(e.date))!==e.date) throw Error('Проверьте дату.');
  if(e.until && e.until<e.date) throw Error('Окончание повтора не может быть раньше события.');
  if(e.end_time && (!e.start_time || e.end_time<=e.start_time)) throw Error('Время окончания должно быть позже начала.');
  return e;
}
