// SuperTable planned orders and regular payments, shown read-only in Calemday (plan: Calemday + SuperTable).
// The schedule maths is copied from SuperTable's data.js so both calendars put a payment on the same day.
const pad = n => String(n).padStart(2, "0");
function monthKey(date = new Date()) { return date.getFullYear() + "-" + pad(date.getMonth() + 1); }
function dateKey(date = new Date()) { return monthKey(date) + "-" + pad(date.getDate()); }
function dateOf(key) { const [y,m] = key.split("-").map(Number); return new Date(y,m-1,1,12); }
function nextMonth(key, offset) { const d=dateOf(key); d.setMonth(d.getMonth()+offset); return monthKey(d); }
  function balance(debt) {
    return debt.principal + debt.interest - debt.payments.reduce((sum,p) => sum + (p.done ? p.amount : 0),0);
  }
function dueForPeriod(plan, period) {
    if (!plan || !period) return "";
    const date = dateOf(period);
    date.setMonth(date.getMonth()+1,0);
    date.setDate(Math.min(date.getDate(), Number(plan.firstDate.slice(-2))));
    return dateKey(date);
  }
function reminderDate(dueDate, sameDay=false) {
    if(sameDay)return dueDate;
    const date = dateOf(dueDate);
    date.setDate(Number(dueDate.slice(-2))-4);
    return dateKey(date);
  }
function installments(debt, from, through) {
    const plan = debt.schedule;
    const recurring = debt.type === "recurring";
    let remaining = recurring ? Infinity : balance(debt);
    if (!plan || debt.closed || remaining <= 0) return [];
    const paid = new Map();
    const periodAmounts = new Map();
    for (const payment of debt.payments) {
      if (payment.done && payment.period) paid.set(payment.period, (paid.get(payment.period) || 0) + payment.amount);
      if (payment.period && payment.periodAmount) periodAmounts.set(payment.period,payment.periodAmount);
    }
    const firstPeriod = plan.firstDate.slice(0,7);
    if(debt.eventOnly && plan.intervalMonths===0){
      if((from && firstPeriod<from)||(through && firstPeriod>through))return [];
      return [{period:firstPeriod,dueDate:plan.firstDate,reminder:reminderDate(plan.firstDate,debt.remindOnDueDate),amount:0}];
    }
    const interval = recurring && Number.isInteger(plan.intervalMonths) && plan.intervalMonths>=1 && plan.intervalMonths<=12 ? plan.intervalMonths : 1;
    const start = dateOf(firstPeriod);
    if (recurring && from && from > firstPeriod) {
      const target = dateOf(from);
      const distance = (target.getFullYear()-start.getFullYear())*12 + target.getMonth()-start.getMonth();
      start.setMonth(start.getMonth()+Math.ceil(distance/interval)*interval);
    }
    if (recurring && !through) {
      let latest = monthKey();
      for (const period of paid.keys()) if (period > latest) latest = period;
      through = nextMonth(latest > firstPeriod ? latest : firstPeriod, interval);
    }
    const items = [];
    for (let i = 0; (recurring || i < plan.months) && remaining > 0; i++) {
      const due = new Date(start.getFullYear(), start.getMonth() + i*interval, 1, 12);
      const period = monthKey(due);
      if (recurring && (due.getFullYear() > 9999 || period > through)) break;
      const amount = Math.min(remaining, (periodAmounts.get(period) || plan.amount) - (paid.get(period) || 0));
      if (amount <= 0 && !debt.eventOnly) continue;
      const dueDate = dueForPeriod(plan,period);
      items.push({period, dueDate, reminder:reminderDate(dueDate,debt.remindOnDueDate), amount});
      remaining -= amount;
    }
    return items;
  }
function calendarPayments(debt, month) {
    const items = new Map();
    for (const item of installments(debt,month,nextMonth(month,1))) {
      items.set(item.period,{...item,payments:[],paid:0});
    }
    for (const payment of debt.payments) {
      // Off-schedule transactions belong to the ledger, not to a second calendar day.
      if (!payment.period && (debt.schedule || payment.openingBalance || payment.note==="Погашено до начала учёта")) continue;
      const key = payment.period || payment.id;
      const dueDate = payment.dueDate || dueForPeriod(debt.schedule,payment.period);
      const reminder = dueDate ? reminderDate(dueDate,debt.remindOnDueDate) : payment.date;
      let item = items.get(key);
      if (!item) {
        if (!reminder.startsWith(month+"-")) continue;
        item = {period:payment.period,dueDate,reminder,amount:0,payments:[],paid:0};
        items.set(key,item);
      }
      if (!item.payments.length) {
        item.dueDate = dueDate;
        item.reminder = reminder;
      }
      item.payments.push(payment);
      if (payment.done) item.paid += payment.amount;
    }
    return [...items.values()].filter(item=>item.reminder.startsWith(month+"-"))
      .map(item=>({...item,done:item.amount===0 && item.paid>0}));
  }

// Items for one month ("YYYY-MM") as read-only Calemday events.
export function supertableItems(debts, month) {
  const out = [];
  for (const [n, debt] of (debts || []).entries()) {
    if (!debt || !Array.isArray(debt.payments)) continue;
    let items = [];
    try { items = calendarPayments(debt, month); } catch { continue; }
    for (const item of items) out.push({
      id: 'st:' + n + ':' + (item.period || item.reminder),
      title: String(debt.name || 'SuperTable'), date: item.reminder, dueDate: item.dueDate,
      amount: debt.eventOnly ? 0 : item.amount, done: item.done, kind: debt.eventOnly ? 'order' : debt.type === 'recurring' ? 'payment' : 'debt',
      start_time: null, end_time: null, repeat: 'none', until: null, source: 'supertable',
    });
  }
  return out;
}
export {monthKey};
