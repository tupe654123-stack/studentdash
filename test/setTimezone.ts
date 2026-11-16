// Runs once before all tests. Israel time makes the daylight-saving tests real:
// clocks go back on 2026-10-25 and forward on 2027-03-26.
export default function setup(): void {
  process.env.TZ = 'Asia/Jerusalem'
}
