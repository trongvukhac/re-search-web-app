const assert = require("node:assert/strict");
const core = require("../public/assets/games/brain-core.js");

for (const key of ["sudoku","tango","queens","lines"]) {
  const levels = new Set(), boards = new Set();
  for (let i=0; i<365; i++) {
    const day = new Date(Date.UTC(2027,0,i+1)).toISOString().slice(0,10);
    const spec = core.getDailyGameSeedAndDifficulty(day,key);
    levels.add(spec.diffLevel);
    const p = core.dailyPuzzle(day,key);
    const answer = p.solution || p.solutionPath || p.solutionCols;
    assert.ok(core.validAnswer(key,p,answer),key+" "+day);
    assert.ok(!core.validAnswer(key,p,answer.slice(1)));
    boards.add(JSON.stringify([p.givens,p.hClues,p.vClues,p.regions,p.nodeNumbers,p.wallsArr]));
    if (key==="sudoku") assert.equal(core.countSudoku6Solutions(p.givens.slice()),1);
    if (key==="tango") {
      const solved = core.solveTangoByDeduction(p.givens,p.hClues,p.vClues);
      assert.ok(solved.solved);
      assert.deepEqual(solved.grid,p.solution);
    }
    if (key==="queens") {
      const n=p.size;
      assert.ok([[6],[7,8],[9],[10]][spec.diffLevel].includes(n));
      assert.equal(core.countQueensSolutionsFast(p.regions,n),1);
      assert.equal(new Set(answer.map((c,r)=>p.regions[r*n+c])).size,n);
      assert.equal(new Set(answer).size,n);
      assert.ok(answer.every((v,r)=>!r || Math.abs(answer[r-1]-v)>1));
    }
  }
  assert.equal(levels.size,4);
  assert.equal(boards.size,365);
  console.log(key, boards.size, "daily boards OK");
}
