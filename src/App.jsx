const { useEffect, useMemo, useRef, useState } = React;

const storageKey = "ganpati-workshop-records-v1";
const dbName = "ganpati-workshop-db";
const dbVersion = 1;
const storeName = "orders";
const tagPrefix = "GNP";
const addonOptions = [
  { name: "Dhoti", price: 500 },
  { name: "Fetha", price: 500 },
  { name: "Jwellary", price: 500 }
];

const baseForm = {
  id: "",
  photo: "",
  customerName: "",
  phone: "",
  address: "",
  idolSize: "",
  idolType: "",
  tagNumber: "",
  bookingDate: "",
  paymentMode: "Cash",
  totalAmount: "",
  advancePaid: "",
  paymentNote: "",
  selectedAddons: [],
  patStatus: "Not given by customer",
  status: "Booked"
};

function createEmptyForm(tagNumber = "") {
  return {
    ...baseForm,
    tagNumber,
    bookingDate: new Date().toISOString().slice(0, 10)
  };
}

function currency(value) {
  const number = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(number);
}

function receiptCurrency(value) {
  const number = Number(value || 0);
  return `Rs. ${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(number)}`;
}

function normalizeRecord(record) {
  return {
    ...record,
    bookingDate: record.bookingDate || record.deliveryDate || "",
    selectedAddons: Array.isArray(record.selectedAddons) ? record.selectedAddons : [],
    patStatus: record.patStatus || "Not given by customer"
  };
}

function addonTotal(record) {
  const selected = Array.isArray(record.selectedAddons) ? record.selectedAddons : [];
  return addonOptions.reduce((sum, addon) => selected.includes(addon.name) ? sum + addon.price : sum, 0);
}

function orderTotal(record) {
  return Number(record.totalAmount || 0) + addonTotal(record);
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, dbVersion);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) {
        const store = db.createObjectStore(storeName, { keyPath: "id" });
        store.createIndex("tagNumber", "tagNumber", { unique: false });
        store.createIndex("customerName", "customerName", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readStoredRecords() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readonly");
    const request = transaction.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result.map(normalizeRecord));
    request.onerror = () => reject(request.error);
  });
}

async function saveStoredRecord(record) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).put(record);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

async function deleteStoredRecord(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

function readLocalStorageRecords() {
  try {
    return (JSON.parse(localStorage.getItem(storageKey)) || []).map(normalizeRecord);
  } catch {
    return [];
  }
}

function nextTagNumber(records) {
  const highest = records.reduce((max, record) => {
    const match = String(record.tagNumber || "").match(/(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `${tagPrefix}-${String(highest + 1).padStart(3, "0")}`;
}

function fileSafe(value) {
  return String(value || "receipt").replace(/[^a-z0-9-]+/gi, "-").replace(/^-|-$/g, "");
}

function pdfEscape(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(value, limit = 66) {
  const words = String(value || "-").split(/\s+/);
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (next.length > limit) {
      if (line) lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  return lines.length ? lines : ["-"];
}

function createReceiptPdfBlob(record) {
  const selectedAddons = Array.isArray(record.selectedAddons) ? record.selectedAddons : [];
  const addonsText = selectedAddons.length ? selectedAddons.map((name) => `${name} (Rs. 500)`).join(", ") : "-";
  const rows = [
    ["Customer Name", record.customerName],
    ["Phone Number", record.phone || "-"],
    ["Address", record.address || "-"],
    ["Booking Date", record.bookingDate || "-"],
    ["Tag Number", record.tagNumber],
    ["Idol Size", record.idolSize || "-"],
    ["Idol Type", record.idolType || "-"],
    ["Add-ons", addonsText],
    ["Pat", record.patStatus || "-"],
    ["Order Status", record.status || "-"],
    ["Payment Mode", record.paymentMode || "-"],
    ["Base Amount", receiptCurrency(record.totalAmount)],
    ["Add-on Amount", receiptCurrency(addonTotal(record))],
    ["Total Amount", receiptCurrency(orderTotal(record))],
    ["Payment Note", record.paymentNote || "-"]
  ];

  const content = [];
  content.push("q 0.93 0.98 1 rg 0 0 595 842 re f Q");
  content.push("q 0.78 0.91 0.98 rg 34 732 527 82 re f Q");
  content.push("q 0.96 0.99 1 rg 34 700 527 32 re f Q");
  content.push("q 1 1 1 rg 34 82 527 612 re f Q");
  content.push("q 0.52 0.75 0.88 RG 34 82 527 732 re S Q");
  content.push("q 0.26 0.58 0.78 rg 34 696 527 4 re f Q");

  content.push("BT");
  content.push("0.05 0.22 0.36 rg");
  content.push("/F1 24 Tf");
  content.push("1 0 0 1 50 786 Tm");
  content.push("(MAHESH MURTI SHALA) Tj");
  content.push("/F1 11 Tf");
  content.push("1 0 0 1 50 762 Tm");
  content.push("(Ganpati Karkhana Receipt) Tj");
  content.push("/F1 10 Tf");
  content.push("1 0 0 1 410 762 Tm");
  content.push(`(${pdfEscape(`Receipt: ${record.tagNumber}`)}) Tj`);
  content.push("/F2 12 Tf");
  content.push("1 0 0 1 50 712 Tm");
  content.push("(Customer & Order Details) Tj");
  content.push("ET");

  const tableX = 50;
  const tableY = 676;
  const labelWidth = 138;
  const valueWidth = 338;
  const rowHeight = 34;
  const tableWidth = labelWidth + valueWidth;
  const tableHeight = rows.length * rowHeight;

  rows.forEach((_, index) => {
    const rowY = tableY - index * rowHeight;
    const shade = index % 2 === 0 ? "0.96 0.99 1" : "1 1 1";
    content.push(`q ${shade} rg ${tableX} ${rowY - rowHeight} ${tableWidth} ${rowHeight} re f Q`);
  });
  content.push(`q 0.66 0.82 0.91 RG ${tableX} ${tableY - tableHeight} ${tableWidth} ${tableHeight} re S Q`);
  content.push(`q 0.66 0.82 0.91 RG ${tableX + labelWidth} ${tableY - tableHeight} m ${tableX + labelWidth} ${tableY} l S Q`);
  rows.forEach((_, index) => {
    const lineY = tableY - index * rowHeight;
    content.push(`q 0.66 0.82 0.91 RG ${tableX} ${lineY} m ${tableX + tableWidth} ${lineY} l S Q`);
  });
  content.push(`q 0.66 0.82 0.91 RG ${tableX} ${tableY - tableHeight} m ${tableX + tableWidth} ${tableY - tableHeight} l S Q`);

  content.push("BT");
  content.push("0.08 0.25 0.39 rg");

  rows.forEach(([label, value], index) => {
    const rowTop = tableY - index * rowHeight;
    const textY = rowTop - 16;
    const wrapped = wrapText(value, 44).slice(0, 2);
    content.push("/F2 10 Tf");
    content.push(`1 0 0 1 ${tableX + 12} ${textY} Tm`);
    content.push(`(${pdfEscape(label)}) Tj`);
    content.push("/F1 11 Tf");
    content.push(`1 0 0 1 ${tableX + labelWidth + 12} ${textY} Tm`);
    content.push(`(${pdfEscape(wrapped[0])}) Tj`);
    wrapped.slice(1).forEach((line) => {
      content.push(`1 0 0 1 ${tableX + labelWidth + 12} ${textY - 14} Tm`);
      content.push(`(${pdfEscape(line)}) Tj`);
    });
  });

  content.push("/F1 10 Tf");
  content.push("0.20 0.36 0.48 rg");
  content.push("1 0 0 1 50 104 Tm");
  content.push("(Thank you for choosing Mahesh Murti Shala. Please keep this receipt for order reference.) Tj");
  content.push("ET");

  const stream = content.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function App() {
  const [records, setRecords] = useState([]);
  const [form, setForm] = useState(createEmptyForm());
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState("");
  const [moneyVisible, setMoneyVisible] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [storageMessage, setStorageMessage] = useState("Loading orders...");
  const [splashVisible, setSplashVisible] = useState(true);
  const fileRef = useRef(null);

  useEffect(() => {
    const splashTimer = window.setTimeout(() => setSplashVisible(false), 1800);
    return () => window.clearTimeout(splashTimer);
  }, []);

  useEffect(() => {
    async function loadRecords() {
      try {
        let storedRecords = await readStoredRecords();
        if (storedRecords.length === 0) {
          const migratedRecords = readLocalStorageRecords();
          await Promise.all(migratedRecords.map(saveStoredRecord));
          storedRecords = migratedRecords;
        }
        setRecords(storedRecords);
        setForm((current) => ({ ...current, tagNumber: current.tagNumber || nextTagNumber(storedRecords) }));
        setStorageMessage("");
      } catch (error) {
        setStorageMessage("Could not open browser storage. Orders may not save until storage is available.");
      }
    }
    loadRecords();
  }, []);

  const activeRecord = records.find((record) => record.id === activeId);

  const filteredRecords = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return records;
    return records.filter((record) =>
      [record.customerName, record.phone, record.tagNumber, record.paymentMode, record.status]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [records, query]);

  const totals = useMemo(() => {
    return records.reduce(
      (summary, record) => {
        const total = orderTotal(record);
        const paid = Number(record.advancePaid || 0);
        summary.orders += 1;
        summary.total += total;
        summary.paid += paid;
        summary.balance += Math.max(total - paid, 0);
        return summary;
      },
      { orders: 0, total: 0, paid: 0, balance: 0 }
    );
  }, [records]);

  function updateField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function toggleAddon(name) {
    setForm((current) => {
      const selected = Array.isArray(current.selectedAddons) ? current.selectedAddons : [];
      return {
        ...current,
        selectedAddons: selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name]
      };
    });
  }

  function handlePhotoUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => updateField("photo", String(reader.result));
    reader.readAsDataURL(file);
  }

  function resetForm() {
    setForm(createEmptyForm(nextTagNumber(records)));
    setActiveId("");
    if (fileRef.current) fileRef.current.value = "";
  }

  function buildRecordFromForm() {
    const id = form.id || crypto.randomUUID();
    const { deliveryDate, ...recordForm } = form;
    const cleanedTag = recordForm.tagNumber.trim() || nextTagNumber(records);
    const duplicateTag = records.some((record) => record.id !== id && String(record.tagNumber || "").toLowerCase() === cleanedTag.toLowerCase());
    if (duplicateTag) {
      return { error: `Tag ${cleanedTag} is already used. Please edit the tag number.` };
    }
    if (!form.id && records.length >= 500) {
      return { error: "This workshop register is full at 500 Ganpati orders." };
    }
    return {
      record: {
      ...recordForm,
      id,
      tagNumber: cleanedTag
      }
    };
  }

  async function saveRecord(event) {
    event.preventDefault();
    const result = buildRecordFromForm();
    if (result.error) {
      setStorageMessage(result.error);
      return;
    }
    const { record } = result;
    try {
      await saveStoredRecord(record);
      const exists = records.some((item) => item.id === record.id);
      const updatedRecords = exists ? records.map((item) => (item.id === record.id ? record : item)) : [record, ...records];
      setRecords(updatedRecords);
      setForm(createEmptyForm(nextTagNumber(updatedRecords)));
      setActiveId("");
      if (fileRef.current) fileRef.current.value = "";
      setStorageMessage("");
    } catch (error) {
      setStorageMessage("Could not save this order. Please try again.");
    }
  }

  async function saveAndSendReceipt() {
    const result = buildRecordFromForm();
    if (result.error) {
      setStorageMessage(result.error);
      return;
    }
    try {
      await saveStoredRecord(result.record);
      const exists = records.some((item) => item.id === result.record.id);
      const updatedRecords = exists ? records.map((item) => (item.id === result.record.id ? result.record : item)) : [result.record, ...records];
      setRecords(updatedRecords);
      setStorageMessage("");
      await createReceipt(result.record, true);
      if (form.id) {
        setForm(result.record);
      } else {
        setForm(createEmptyForm(nextTagNumber(updatedRecords)));
        if (fileRef.current) fileRef.current.value = "";
      }
    } catch (error) {
      setStorageMessage("Could not save this order before creating receipt.");
    }
  }

  function editRecord(record) {
    setForm(record);
    setActiveId(record.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteRecord(id) {
    try {
      await deleteStoredRecord(id);
      setRecords((current) => current.filter((record) => record.id !== id));
      if (activeId === id) resetForm();
      setDeleteCandidate(null);
    } catch (error) {
      setStorageMessage("Could not delete this order. Please try again.");
    }
  }

  function askToDelete(record) {
    setDeleteCandidate(record);
  }

  async function createReceipt(record, openWhatsapp = false) {
    if (!record.customerName || !record.tagNumber) {
      setStorageMessage("Add customer name and tag number before creating a receipt.");
      return;
    }

    const filename = `${fileSafe(record.tagNumber)}-${fileSafe(record.customerName)}-receipt.pdf`;
    const pdfBlob = createReceiptPdfBlob(record);

    if (openWhatsapp) {
      downloadBlob(pdfBlob, filename);
      const phone = record.phone.replace(/\D/g, "");
      if (phone) {
        const message = encodeURIComponent(
          `Namaste ${record.customerName}, your Mahesh Murti Shala receipt is ready. Tag: ${record.tagNumber}.`
        );
        window.open(`https://wa.me/91${phone.slice(-10)}?text=${message}`, "_blank");
        setStorageMessage("Receipt PDF downloaded. WhatsApp opened for this customer's number.");
      } else {
        setStorageMessage("Receipt PDF downloaded, but no customer phone number is available for WhatsApp.");
      }
      return;
    }

    downloadBlob(pdfBlob, filename);
    setStorageMessage("Receipt PDF downloaded.");
  }

  return (
    <>
    {splashVisible && <SplashScreen />}
    <main className={`appShell ${splashVisible ? "appShellLoading" : ""}`}>
      <section className="topBar">
        <div>
          <p className="eyebrow">Workshop Desk</p>
          <h1>Ganpati Orders</h1>
          <p className="brandMark">Som's Programz</p>
        </div>
        <div className="summaryStrip" aria-label="Workshop summary">
          <SummaryItem label="Orders" value={totals.orders} />
          <SummaryItem label="Capacity" value={`${totals.orders}/500`} />
          {moneyVisible ? (
            <>
              <SummaryItem label="Collected" value={currency(totals.paid)} privateValue />
              <SummaryItem label="Balance" value={currency(totals.balance)} privateValue />
            </>
          ) : (
            <button className="revealButton privateToggle" type="button" onClick={() => setMoneyVisible(true)} title="Private workshop amounts">
              ...
            </button>
          )}
        </div>
      </section>

      {storageMessage && <div className="noticeBar">{storageMessage}</div>}

      <section className="workspace">
        <form className="editorPanel" onSubmit={saveRecord}>
          <div className="panelHeader">
            <div>
              <p className="eyebrow">{form.id ? "Edit Booking" : "New Booking"}</p>
              <h2>{form.id ? form.customerName || "Update customer" : "Customer details"}</h2>
            </div>
            {form.id && (
              <div className="headerActions">
                <button className="ghostButton" type="button" onClick={resetForm}>
                  New
                </button>
                <button className="dangerTextButton" type="button" onClick={() => askToDelete(form)}>
                  Delete order
                </button>
              </div>
            )}
          </div>

          <div className="photoField">
            <div className="photoPreview">
              {form.photo ? <img src={form.photo} alt="Ganpati idol preview" /> : <span>Photo</span>}
            </div>
            <div>
              <label htmlFor="photo">Upload idol photo</label>
              <input id="photo" ref={fileRef} type="file" accept="image/*" onChange={handlePhotoUpload} />
            </div>
          </div>

          <div className="formGrid">
            <Field label="Customer name" required value={form.customerName} onChange={(value) => updateField("customerName", value)} />
            <Field label="Phone number" type="tel" value={form.phone} onChange={(value) => updateField("phone", value)} />
            <Field label="Auto tag number (editable)" value={form.tagNumber} placeholder="GNP-001" onChange={(value) => updateField("tagNumber", value)} />
            <Field label="Booking date" type="date" value={form.bookingDate} onChange={(value) => updateField("bookingDate", value)} />
            <Field label="Idol size" value={form.idolSize} placeholder="3 ft" onChange={(value) => updateField("idolSize", value)} />
            <label>
              Idol type
              <select value={form.idolType} onChange={(event) => updateField("idolType", event.target.value)}>
                <option value="">Select idol type</option>
                <option>Shadu Mati</option>
                <option>Plaster of Paris</option>
                <option>Lagda</option>
              </select>
            </label>
          </div>

          <section className="optionSection">
            <div className="paymentHeader">
              <h3>Selectable add-ons</h3>
              <span>{currency(addonTotal(form))} added</span>
            </div>
            <div className="checkGrid">
              {addonOptions.map((addon) => (
                <label className="checkOption" key={addon.name}>
                  <input
                    type="checkbox"
                    checked={(form.selectedAddons || []).includes(addon.name)}
                    onChange={() => toggleAddon(addon.name)}
                  />
                  <span>{addon.name}</span>
                  <strong>{currency(addon.price)}</strong>
                </label>
              ))}
            </div>
          </section>

          <section className="optionSection">
            <div className="paymentHeader">
              <h3>Pat</h3>
            </div>
            <div className="segmentedField">
              <label>
                <input
                  type="radio"
                  name="patStatus"
                  checked={form.patStatus === "Given by customer"}
                  onChange={() => updateField("patStatus", "Given by customer")}
                />
                <span>Given by customer</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="patStatus"
                  checked={form.patStatus === "Not given by customer"}
                  onChange={() => updateField("patStatus", "Not given by customer")}
                />
                <span>Not given</span>
              </label>
            </div>
          </section>

          <label className="fullField">
            Address
            <textarea value={form.address} onChange={(event) => updateField("address", event.target.value)} rows="3" />
          </label>

          <div className="paymentBlock">
            <div className="paymentHeader">
              <h3>Payment details</h3>
              {moneyVisible ? (
                <span className="privateAmount">{currency(Math.max(orderTotal(form) - Number(form.advancePaid || 0), 0))} balance</span>
              ) : (
                <button className="smallRevealButton privateToggle" type="button" onClick={() => setMoneyVisible(true)} title="Private workshop amounts">
                  ...
                </button>
              )}
            </div>
            <div className="formGrid">
              <label>
                Payment mode
                <select value={form.paymentMode} onChange={(event) => updateField("paymentMode", event.target.value)}>
                  <option>Cash</option>
                  <option>UPI</option>
                  <option>Card</option>
                  <option>Bank Transfer</option>
                  <option>Mixed</option>
                </select>
              </label>
              <label>
                Status
                <select value={form.status} onChange={(event) => updateField("status", event.target.value)}>
                  <option>Booked</option>
                  <option>In Progress</option>
                  <option>Ready</option>
                  <option>Delivered</option>
                </select>
              </label>
              <Field label="Base amount" type="number" value={form.totalAmount} onChange={(value) => updateField("totalAmount", value)} />
              <Field label="Advance paid" type="number" value={form.advancePaid} onChange={(value) => updateField("advancePaid", value)} />
            </div>
            <div className="amountPreview">
              <span>Base {currency(form.totalAmount)}</span>
              <span>Add-ons {currency(addonTotal(form))}</span>
              <strong>Total {currency(orderTotal(form))}</strong>
            </div>
            <label className="fullField">
              Payment note
              <input value={form.paymentNote} placeholder="UPI ref, pending amount note, or receipt detail" onChange={(event) => updateField("paymentNote", event.target.value)} />
            </label>
          </div>

          <div className="formActions">
            <button className="primaryButton" type="submit">
              {form.id ? "Save changes" : "Add booking"}
            </button>
            <button className="secondaryButton" type="button" onClick={() => createReceipt(form, false)}>
              PDF receipt
            </button>
            <button className="secondaryButton" type="button" onClick={saveAndSendReceipt}>
              WhatsApp receipt
            </button>
          </div>
        </form>

        <section className="recordsPanel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Order Register</p>
              <h2>Bookings</h2>
            </div>
            <input className="searchInput" placeholder="Search by tag number or name..." value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>

          <div className="recordList">
            {filteredRecords.length === 0 ? (
              <div className="emptyState">
                <strong>No bookings yet</strong>
                <span>Add the first customer order from the form.</span>
              </div>
            ) : (
              filteredRecords.map((record) => (
                <RecordCard
                  key={record.id}
                  record={record}
                  onEdit={editRecord}
                  onFocus={setActiveId}
                  onReceipt={createReceipt}
                  moneyVisible={moneyVisible}
                />
              ))
            )}
          </div>
        </section>
      </section>

      {activeRecord && (
        <aside className="detailDock">
          <button type="button" aria-label="Close detail panel" onClick={() => setActiveId("")}>
            x
          </button>
          <strong>{activeRecord.tagNumber}</strong>
          <span>{activeRecord.customerName}</span>
          {moneyVisible ? (
            <span>
              <span className="privateAmount">Collected {currency(activeRecord.advancePaid)}, balance {currency(Math.max(orderTotal(activeRecord) - Number(activeRecord.advancePaid || 0), 0))}</span>
            </span>
          ) : (
            <button className="smallRevealButton dockReveal privateToggle" type="button" onClick={() => setMoneyVisible(true)} title="Private workshop amounts">
              ...
            </button>
          )}
        </aside>
      )}

      {deleteCandidate && (
        <div className="modalOverlay" role="presentation">
          <section className="confirmDialog" role="dialog" aria-modal="true" aria-labelledby="delete-title">
            <p className="eyebrow">Confirm Delete</p>
            <h2 id="delete-title">Delete this order?</h2>
            <p>
              This will remove {deleteCandidate.customerName || "this customer"} with tag {deleteCandidate.tagNumber}. You can cancel if this was opened by mistake.
            </p>
            <div className="confirmActions">
              <button className="ghostButton" type="button" onClick={() => setDeleteCandidate(null)}>
                Cancel
              </button>
              <button className="dangerButton" type="button" onClick={() => deleteRecord(deleteCandidate.id)}>
                Yes, delete
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
    </>
  );
}

function SplashScreen() {
  const pins = ["tall", "short", "mid", "tall", "mid", "short", "tall", "mid"];

  return (
    <section className="splashScreen" aria-label="Loading">
      <div className="pinBoard" aria-hidden="true">
        {pins.map((size, index) => <span key={`${size}-${index}`} className={`pinTile ${size}`} />)}
      </div>
      <div className="splashBrand">
        <span>Som's Programz</span>
      </div>
    </section>
  );
}

function SummaryItem({ label, value, privateValue = false }) {
  return (
    <div className={privateValue ? "privateSummary" : ""}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Field({ label, value, onChange, type = "text", required = false, placeholder = "" }) {
  return (
    <label>
      {label}
      <input required={required} type={type} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function RecordCard({ record, onEdit, onFocus, onReceipt, moneyVisible }) {
  const balance = Math.max(orderTotal(record) - Number(record.advancePaid || 0), 0);

  return (
    <article className="recordCard" onClick={() => onFocus(record.id)}>
      <div className="thumb">{record.photo ? <img src={record.photo} alt={`${record.customerName} Ganpati`} /> : <span>{record.tagNumber.slice(-3)}</span>}</div>
      <div className="recordInfo">
        <div>
          <strong>{record.customerName || "Unnamed customer"}</strong>
          <span>{record.phone || "No phone"} · {record.tagNumber}</span>
        </div>
        <div className="metaLine">
          <span>{record.status}</span>
          <span>{record.paymentMode}</span>
          {record.selectedAddons?.length > 0 && <span>Add-ons {record.selectedAddons.length}</span>}
          {record.patStatus && <span>Pat: {record.patStatus}</span>}
          {record.bookingDate && <span>Booked {record.bookingDate}</span>}
          {moneyVisible && <span className="privateAmount">Collected {currency(record.advancePaid)}</span>}
          {moneyVisible && <span className="privateAmount">Balance {currency(balance)}</span>}
        </div>
      </div>
      <div className="actions">
        <button type="button" onClick={(event) => { event.stopPropagation(); onEdit(record); }}>
          Edit
        </button>
        <button type="button" onClick={(event) => { event.stopPropagation(); onReceipt(record, false); }}>
          PDF
        </button>
        <button type="button" onClick={(event) => { event.stopPropagation(); onReceipt(record, true); }}>
          WhatsApp
        </button>
      </div>
    </article>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
