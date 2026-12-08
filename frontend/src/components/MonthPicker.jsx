export default function MonthPicker({ month, year, onChange }) {
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  return (
    <div className="month-picker">
      <select aria-label="Month" value={month} onChange={(event) => onChange(Number(event.target.value), year)}>
        {months.map((name, index) => <option value={index + 1} key={name}>{name}</option>)}
      </select>
      <select aria-label="Year" value={year} onChange={(event) => onChange(month, Number(event.target.value))}>
        {[2024,2025,2026,2027].map((value) => <option key={value}>{value}</option>)}
      </select>
    </div>
  );
}
