"use client";
// Studio · Payments & cashflow.
// Every job's deposit and balance on one screen, at the price of its linked quote or, without one, of its size at the workspace's own
// settings, and what is received and still owed over all of them. The invoice itself is the linked quote's.
import { useEffect, useMemo, useState } from "react";
import {
  useLang, tx, PreviewHeader, MockNote,
  useStudioClient, useStudioJobs, ClientBar, useToast,
  jobMoneySummary, setPayRecord, useFmt, jobName,
} from "../studio-kit.jsx";

const TX = {
  title: { en: "Payments & cashflow", ro: "Încasări & flux de numerar", ru: "Оплаты и денежный поток", uk: "Оплати й грошовий потік" },
  sub: {
    en: "Deposit and balance per job, and what you have received and still have to collect.",
    ro: "Avans și rest per lucrare, și cât ai încasat și mai ai de încasat.",
    ru: "Аванс и остаток по каждому объекту, сколько получено и сколько ещё получить.",
    uk: "Аванс і залишок за кожним об’єктом, скільки отримано і скільки ще отримати.",
  },
  note: {
    en: "Amounts come from the linked quote or, without one, from the job's size at your prices in Settings. What you mark here shows on the job in the Workshop too.",
    ro: "Sumele vin din oferta legată sau, fără ofertă, din mărimea sistemului la prețurile tale din Setări. Ce marchezi aici apare și la lucrare, în Atelier.",
    ru: "Суммы берутся из связанного КП или, без него, из мощности объекта по вашим ценам в настройках. Отмеченное здесь видно и в Мастерской.",
    uk: "Суми беруться з пов’язаної пропозиції або, без неї, з потужності об’єкта за вашими цінами в налаштуваннях. Позначене тут видно і в Майстерні.",
  },
  addJobLink: { en: "Add a job in the Workshop", ro: "Adaugă o lucrare în Atelier", ru: "Добавить объект в Мастерской", uk: "Додати об’єкт у Майстерні" },
  markPaidDep: { en: "deposit paid", ro: "avans plătit", ru: "аванс оплачен", uk: "аванс оплачено" },
  markDone: { en: "settled", ro: "achitat", ru: "закрыт", uk: "закрито" },
  month: { en: "All jobs", ro: "Toate lucrările", ru: "Все объекты", uk: "Усі об’єкти" },
  received: { en: "Received", ro: "Încasat", ru: "Получено", uk: "Отримано" },
  owed: { en: "Clients owe you (incoming)", ro: "Îți datorează clienții (de încasat)", ru: "Вам должны клиенты (поступления)", uk: "Вам винні клієнти (надходження)" },
  total: { en: "Contract value", ro: "Valoare contracte", ru: "Сумма договоров", uk: "Сума договорів" },
  jobs: { en: "Jobs", ro: "Lucrări", ru: "Объекты", uk: "Об’єкти" },
  c_client: { en: "Client", ro: "Client", ru: "Клиент", uk: "Клієнт" },
  c_value: { en: "Contract", ro: "Contract", ru: "Контракт", uk: "Контракт" },
  c_dep: { en: "Deposit", ro: "Avans", ru: "Аванс", uk: "Аванс" },
  c_bal: { en: "Balance", ro: "Rest", ru: "Остаток", uk: "Залишок" },
  c_state: { en: "State", ro: "Stare", ru: "Статус", uk: "Статус" },
  paid: { en: "paid", ro: "plătit", ru: "оплачен", uk: "оплачено" },
  awaiting: { en: "awaiting deposit", ro: "așteaptă avansul", ru: "ждём аванс", uk: "чекаємо аванс" },
  done: { en: "settled", ro: "achitat", ru: "закрыт", uk: "закрито" },
  invoice: { en: "Invoice", ro: "Factura", ru: "Счёт", uk: "Рахунок" },
  invLinked: { en: "The invoice for {name} is made from its quote, with your firm's details, number and VAT.", ro: "Factura pentru {name} se face din oferta ei, cu datele firmei, numărul și TVA-ul tău.", ru: "Счёт для «{name}» делается из его КП, с реквизитами, номером и НДС вашей фирмы.", uk: "Рахунок для «{name}» робиться з його пропозиції, з реквізитами, номером і ПДВ вашої фірми." },
  invNone: { en: "{name} has no quote yet. Link one or make it from the job, and the invoice comes from there.", ro: "{name} nu are încă o ofertă. Leagă una sau creeaz-o din lucrare, iar factura se face de acolo.", ru: "У «{name}» ещё нет КП. Свяжите его или создайте из объекта, и счёт будет оттуда.", uk: "У «{name}» ще немає пропозиції. Зв’яжіть її або створіть з об’єкта, і рахунок буде звідти." },
  invOpen: { en: "Open the invoice", ro: "Deschide factura", ru: "Открыть счёт", uk: "Відкрити рахунок" },
  invLink: { en: "Open the job", ro: "Deschide lucrarea", ru: "Открыть объект", uk: "Відкрити об’єкт" },
  t_depOn: { en: "Marked deposit paid", ro: "Marcat avans plătit", ru: "Отмечен аванс оплачен", uk: "Позначено: аванс оплачено" },
  t_depOff: { en: "Marked deposit unpaid", ro: "Marcat avans neplătit", ru: "Отмечено: аванс не оплачен", uk: "Позначено: аванс не оплачено" },
  t_doneOn: { en: "Marked settled", ro: "Marcat achitat", ru: "Отмечено: закрыт", uk: "Позначено: закрито" },
  t_doneOff: { en: "Marked not settled", ro: "Marcat neachitat", ru: "Отмечено: не закрыт", uk: "Позначено: не закрито" },
};

export default function PaymentsPreview() {
  const { MONEY } = useFmt();
  const lang = useLang();
  const T = (o) => tx(o, lang);
  const { client } = useStudioClient();
  const { jobs: allJobs, activeId } = useStudioJobs();
  const [toast, fire] = useToast();
  // Pay records live outside React state (their own localStorage keys), so a
  // write to one doesn't itself trigger a re-render or a memo recompute —
  // `tick` is a real, read dependency (not just the setter, which never
  // changes reference and would silently never invalidate the memo below).
  const [tick, bump] = useState(0);
  useEffect(() => { document.title = `${tx(TX.title, lang)} | VoltMira Studio`; }, [lang]);

  const rows = useMemo(
    () => allJobs.map((j) => ({ job: j, money: jobMoneySummary(j) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allJobs, tick]
  );

  const patchPay = (jobId, patch) => { setPayRecord(jobId, patch); bump((n) => n + 1); };

  // as on the Workshop's first page: what is not collected yet is still to collect, deposit and balance alike
  let received = 0, total = 0;
  for (const { money } of rows) { total += money.eur; received += money.done ? money.eur : money.depPaid ? money.dep : 0; }

  function stateOf(money) {
    if (money.done) return ["done", "done"];
    if (!money.depPaid) return ["awaiting", "await"];
    return ["paid", "ok"];      // deposit paid, balance not yet settled
  }


  return (
    <>
      {toast}
      <PreviewHeader slug="payments" lang={lang} title={T(TX.title)} sub={T(TX.sub)} />
      <MockNote>{T(TX.note)}</MockNote>

      <ClientBar lang={lang} />

      {/* cashflow */}
      <div className="pv-panel pv-noprint">
        <h3>{T(TX.month)}</h3>
        <div className="pv-metrics">
          <div className="pv-metric good"><b>{MONEY(received)}</b><span>{T(TX.received)}</span></div>
          <div className="pv-metric"><b>{MONEY(total - received)}</b><span>{T(TX.owed)}</span></div>
          <div className="pv-metric"><b>{MONEY(total)}</b><span>{T(TX.total)}</span></div>
        </div>
      </div>

      {/* jobs ledger — every job from the Studio hub, real deposit/balance from the quote */}
      <div className="pv-panel pv-noprint">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
          <h3 style={{ margin: 0, flex: 1 }}>{T(TX.jobs)}</h3>
          <a className="btn ghost sm" href="/studio">{T(TX.addJobLink)}</a>
        </div>

        <div className="pv-tbl-wrap pmt-wrap">
          <table className="pv-tbl pmt-tbl">
            <thead><tr>
              <th>{T(TX.c_client)}</th><th className="th-r">{T(TX.c_value)}</th>
              <th className="th-r">{T(TX.c_dep)}</th><th className="th-r">{T(TX.c_bal)}</th><th>{T(TX.c_state)}</th><th></th>
            </tr></thead>
            <tbody>
              {rows.map(({ job, money }) => {
                const [lbl, cls] = stateOf(money);
                const isActive = job.id === activeId;
                return (
                  <tr key={job.id} style={isActive ? { background: "var(--green-tint)" } : undefined}>
                    <td><b>{jobName(job, lang)}</b><div style={{ color: "var(--muted)", fontSize: 11.5 }}>{String(job.address || "").split(",")[0]}</div></td>
                    <td className="num">{MONEY(money.eur)}</td>
                    <td className="num" data-l={T(TX.c_dep)}>{MONEY(money.dep)}<div style={{ fontSize: 10.5, color: money.depPaid ? "var(--green)" : "var(--muted)" }}>{money.depPaid ? T(TX.paid) : T(TX.awaiting)}</div></td>
                    <td className="num" data-l={T(TX.c_bal)}>{money.done ? <span style={{ color: "var(--muted)" }}>{MONEY(0)}</span> : MONEY(money.bal)}</td>
                    <td><span className={"vm-tag " + ({ ok: "ok", done: "ok", await: "warn" }[cls] || "")}>{T(TX[lbl])}</span></td>
                    <td>
                      <div className="pmt-acts">
                        <button className={"pmt-mini" + (money.depPaid ? " on" : "")} title={T(TX.markPaidDep)}
                          onClick={() => { patchPay(job.id, { depPaid: !money.depPaid }); fire(T(money.depPaid ? TX.t_depOff : TX.t_depOn)); }}>{T(TX.markPaidDep)}</button>
                        <button className={"pmt-mini" + (money.done ? " on" : "")} title={T(TX.markDone)}
                          onClick={() => { patchPay(job.id, { done: !money.done, depPaid: money.done ? money.depPaid : true }); fire(T(money.done ? TX.t_doneOff : TX.t_doneOn)); }}>{T(TX.markDone)}</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* The invoice is the quote's: numbered by the workspace, with the firm's details and its VAT. What stood here printed one made-up
          number, FF-2026-0148, "VoltMira" as the seller and 20% VAT for every installer. */}
      <div className="pv-panel pv-noprint">
        <h3>{T(TX.invoice)}</h3>
        <p style={{ margin: "0 0 10px" }}>{T(client.projectId ? TX.invLinked : TX.invNone).replace("{name}", jobName(client, lang))}</p>
        {client.projectId
          ? <a className="btn primary sm" href={`/projects/${client.projectId}/invoice`}>{T(TX.invOpen)}</a>
          : <a className="btn ghost sm" href={`/studio/jobs/${client.id}`}>{T(TX.invLink)}</a>}
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .qt-flag{border-radius:0;padding:10px 13px;font-size:12.5px;font-weight:600}
        .qt-flag.ok{background:var(--green-tint);color:var(--green)}
        .pmt-form{display:grid;grid-template-columns:2fr 1.4fr 1.2fr .8fr auto;gap:10px;align-items:end;
          background:var(--paper);border:1px solid var(--line);border-radius:0;padding:13px;margin-bottom:14px}
        @media(max-width:720px){.pmt-form{grid-template-columns:1fr 1fr}}
        .pmt-form label{display:flex;flex-direction:column;gap:5px;font-size:11.5px;font-weight:600;color:var(--muted)}
        .pmt-acts{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
        /* in a narrow card each job is a block: the client and the value first, then the deposit, the balance and the buttons */
        .pmt-wrap{container:pmt / inline-size}
        @container pmt (max-width:640px){
          .pmt-tbl,.pmt-tbl tbody{display:block}
          .pmt-tbl thead{display:none}
          .pmt-tbl tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;align-items:start;padding:14px 10px;border-bottom:1px solid var(--line)}
          .pmt-tbl tr:last-child{border-bottom:0}
          .pmt-tbl td{display:block;min-width:0;padding:0;border:0}
          .pmt-tbl td:nth-child(2){font-weight:700}
          .pmt-tbl td[data-l]{text-align:left}
          .pmt-tbl td[data-l]::before{content:attr(data-l);display:block;font-size:12px;color:var(--muted)}
          .pmt-tbl td:nth-child(6){justify-self:end}
        }
        .pmt-mini{font-family:inherit;font-size:10.5px;font-weight:600;border:1px solid var(--line);background:var(--paper-2);
          color:var(--muted);border-radius:var(--btn-r,6px);padding:4px 8px;cursor:pointer;white-space:nowrap;transition:all .14s}
        .pmt-mini:hover{border-color:var(--green);color:var(--green)}
        .pmt-mini.on{background:var(--green);border-color:var(--green);color:var(--on-green)}
        .pmt-mini.del{color:var(--red);font-size:13px;line-height:1;padding:4px 9px}
        .pmt-mini.del:hover{border-color:var(--red);background:var(--red);color:var(--paper-2)}
      ` }} />
    </>
  );
}
