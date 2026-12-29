'use client';
import {useEffect, useState} from 'react';
type Task = {id:string; title:string; done:boolean; date:string};
type Expense = {id:string; title:string; amount:number};
type Event = {id:string; title:string; date:string};
type Data = {name:string; tasks:Task[]; expenses:Expense[]; events:Event[]};
const empty:Data={name:'',tasks:[],expenses:[],events:[]};
const pages=['Dashboard','Tasks','Calendar','Expenses','Assistant','Documents','Settings'];
export default function Home(){
 const [page,setPage]=useState('Dashboard'); const [data,setData]=useState<Data>(empty); const [loaded,setLoaded]=useState(false);
 const [title,setTitle]=useState(''); const [date,setDate]=useState(''); const [amount,setAmount]=useState(''); const [reply,setReply]=useState('');
 useEffect(()=>{try{const raw=localStorage.getItem('sarvam-demo-v1'); if(raw)setData(JSON.parse(raw));}catch{} setLoaded(true);},[]);
 useEffect(()=>{if(loaded)localStorage.setItem('sarvam-demo-v1',JSON.stringify(data));},[data,loaded]);
 function go(p:string){setPage(p);setTitle('');setDate('');setAmount('');setReply('');}
 function add(e:React.FormEvent){e.preventDefault(); if(!title.trim())return; const id=crypto.randomUUID();
 if(page==='Tasks')setData(d=>({...d,tasks:[...d.tasks,{id,title:title.trim(),done:false,date}]}));
 if(page==='Calendar'&&date)setData(d=>({...d,events:[...d.events,{id,title:title.trim(),date}]}));
 if(page==='Expenses'&&Number(amount)>0)setData(d=>({...d,expenses:[...d.expenses,{id,title:title.trim(),amount:Number(amount)}]}));
 setTitle('');setDate('');setAmount('');}
 const total=data.expenses.reduce((a,b)=>a+b.amount,0);
 const remove=(kind:'tasks'|'events'|'expenses',id:string)=>setData(d=>({...d,[kind]:d[kind].filter(x=>x.id!==id)}));
 return <div className="shell"><aside><div className="brand">◈ SARVAM</div><p className="muted">Everyday life ecosystem</p><nav>{pages.map(p=><button key={p} className={p===page?'active':''} onClick={()=>go(p)}>{p}</button>)}</nav><small>Local demo · v1</small></aside><main><header><span>SARVAM / {page}</span><span className="pill">Demo mode</span></header>
 {page==='Dashboard'&&<><section className="hero"><p className="eyebrow">AI-POWERED EVERYDAY LIFE ECOSYSTEM</p><h1>Everything You Need,<br/><em>Connected.</em></h1><p>Welcome{data.name?`, ${data.name}`:''}. Organise your everyday life in one place.</p><button onClick={()=>go('Tasks')}>Manage tasks →</button></section><div className="grid">{[['Open tasks',data.tasks.filter(t=>!t.done).length,'Tasks'],['Calendar events',data.events.length,'Calendar'],['Expenses',`₹${total.toFixed(2)}`,'Expenses']].map(([label,value,p])=><button className="tile" key={label} onClick={()=>go(String(p))}><span>{label}</span><strong>{value}</strong></button>)}</div><h2>How SARVAM works</h2><div className="grid">{['Tell','Understand','Plan','Complete'].map((s,i)=><div className="tile" key={s}><small>0{i+1}</small><h3>{s}</h3></div>)}</div></>}
 {(page==='Tasks'||page==='Calendar'||page==='Expenses')&&<><h1>{page}</h1><p className="muted">Saved locally in this browser.</p><form onSubmit={add}><input required placeholder={page==='Expenses'?'Expense description':page==='Calendar'?'Event title':'Task title'} value={title} onChange={e=>setTitle(e.target.value)}/>{page!=='Expenses'&&<input type="date" required={page==='Calendar'} value={date} onChange={e=>setDate(e.target.value)}/ >}{page==='Expenses'&&<input type="number" min="0.01" step="0.01" required placeholder="Amount (INR)" value={amount} onChange={e=>setAmount(e.target.value)}/>}<button>Add</button></form>
 {page==='Tasks'&&data.tasks.map(t=><div className="item" key={t.id}><label><input type="checkbox" checked={t.done} onChange={()=>setData(d=>({...d,tasks:d.tasks.map(x=>x.id===t.id?{...x,done:!x.done}:x)}))}/><span className={t.done?'done':''}>{t.title} {t.date&&`· ${t.date}`}</span></label><button onClick={()=>remove('tasks',t.id)}>Delete</button></div>)}
 {page==='Calendar'&&data.events.map(t=><div className="item" key={t.id}><span>{t.title} · {t.date}</span><button onClick={()=>remove('events',t.id)}>Delete</button></div>)}
 {page==='Expenses'&&<><h2>Total: ₹{total.toFixed(2)}</h2>{data.expenses.map(t=><div className="item" key={t.id}><span>{t.title} · ₹{t.amount.toFixed(2)}</span><button onClick={()=>remove('expenses',t.id)}>Delete</button></div>)}</>}
 {((page==='Tasks'&&!data.tasks.length)||(page==='Calendar'&&!data.events.length)||(page==='Expenses'&&!data.expenses.length))&&<p className="muted">Nothing here yet. Add your first entry above.</p>}</>}
 {page==='Assistant'&&<><h1>Assistant</h1><p>Demo assistant — no live AI connection. Try asking about your tasks.</p><form onSubmit={e=>{e.preventDefault();setReply(`You have ${data.tasks.filter(t=>!t.done).length} open tasks. Visit Tasks to manage them.`);setTitle('');}}><input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ask about your tasks"/><button>Ask</button></form>{reply&&<div className="tile">{reply}</div>}</>}
 {page==='Documents'&&<><h1>Document vault</h1><p className="tile">Coming later. Private storage and access controls are not configured. Do not upload sensitive documents.</p></>}
 {page==='Settings'&&<><h1>Settings</h1><form onSubmit={e=>{e.preventDefault();setData(d=>({...d,name:title.trim()}));setTitle('');}}><input placeholder="Display name" value={title} onChange={e=>setTitle(e.target.value)} required/><button>Save</button></form><p>Current name: {data.name||'Not set'}</p><p className="muted">Demo data stays in this browser. Clearing browser storage deletes it.</p></>}
 <footer>© SARVAM · Everything You Need, Connected.</footer></main></div>;
}
