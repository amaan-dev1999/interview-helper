import { Component, ChangeDetectorRef, ChangeDetectionStrategy, ViewChild, ElementRef, AfterViewChecked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AtsService } from '../../services/ats.service';
import { AiScreeningService } from '../../services/ai-screening.service';
import { CandidateService } from '../../services/candidate.service';
import { JdParserService, JdParseResult } from '../../services/jd-parser.service';
import { ScreeningCriteria, ResumeResult, DEFAULT_CRITERIA, AgentState, createAgentStates, ROLE_PRESETS, RolePreset } from '../../models/ats.model';

@Component({
  selector: 'app-ats',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ats.html',
  styleUrl: './ats.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AtsComponent implements AfterViewChecked {
  criteria: ScreeningCriteria = { ...DEFAULT_CRITERIA };
  results: ResumeResult[] = [];
  processing = false;
  processingCount = 0;
  processedCount = 0;
  newRequiredSkill = '';
  newPreferredSkill = '';
  showCriteria = false;
  expandedIndex: number | null = null;
  filterMode: 'all' | 'passed' | 'failed' = 'all';
  useAi = false;
  isDragOver = false;
  sortBy: 'score-desc' | 'score-asc' | 'name' | 'default' = 'default';
  showConfirmClear = false;
  toastMessage = '';
  toastType: 'success' | 'error' | 'info' = 'info';
  showToast = false;
  processingStartTime = 0;
  processingElapsed = '';
  private timerInterval: any = null;
  rolePresets: RolePreset[] = ROLE_PRESETS;
  selectedPreset = '';
  showPresets = false;
  showScheduleModal = false;
  scheduleCandidate: ResumeResult | null = null;

  // JD Upload state
  jdParsing = false;
  jdParseResult: JdParseResult | null = null;
  jdFileName = '';
  jdIsDragOver = false;

  // Currently processing result (for live agent view)
  activeResult: ResumeResult | null = null;

  @ViewChild('chartCanvas') chartCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('scoreChartCanvas') scoreChartCanvas!: ElementRef<HTMLCanvasElement>;
  private chartsDrawn = false;

  constructor(
    private atsService: AtsService,
    private aiService: AiScreeningService,
    private candidateService: CandidateService,
    private jdParser: JdParserService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngAfterViewChecked(): void {
    if (this.doneCount > 0 && this.chartCanvas && !this.chartsDrawn) {
      this.drawCharts();
      this.chartsDrawn = true;
    }
  }

  private drawCharts(): void {
    this.drawDonutChart();
    this.drawScoreChart();
  }

  private drawDonutChart(): void {
    const canvas = this.chartCanvas?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const passed = this.passedCount;
    const failed = this.failedCount;
    const total = passed + failed;
    if (total === 0) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(cx, cy) - 10;
    const innerR = r * 0.6;

    ctx.clearRect(0, 0, w, h);

    // Draw passed arc
    const passAngle = (passed / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + passAngle);
    ctx.arc(cx, cy, innerR, -Math.PI / 2 + passAngle, -Math.PI / 2, true);
    ctx.closePath();
    const passGrad = ctx.createLinearGradient(0, 0, w, h);
    passGrad.addColorStop(0, '#22c55e');
    passGrad.addColorStop(1, '#4ade80');
    ctx.fillStyle = passGrad;
    ctx.fill();

    // Draw failed arc
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2 + passAngle, -Math.PI / 2 + Math.PI * 2);
    ctx.arc(cx, cy, innerR, -Math.PI / 2 + Math.PI * 2, -Math.PI / 2 + passAngle, true);
    ctx.closePath();
    const failGrad = ctx.createLinearGradient(0, 0, w, h);
    failGrad.addColorStop(0, '#ef4444');
    failGrad.addColorStop(1, '#f87171');
    ctx.fillStyle = failGrad;
    ctx.fill();

    // Center text
    ctx.fillStyle = '#1e1b4b';
    ctx.font = 'bold 28px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round((passed / total) * 100)}%`, cx, cy - 8);
    ctx.font = '600 11px system-ui';
    ctx.fillStyle = '#9ca3af';
    ctx.fillText('Pass Rate', cx, cy + 14);
  }

  private drawScoreChart(): void {
    const canvas = this.scoreChartCanvas?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const doneResults = this.results.filter(r => r.status === 'done');
    if (doneResults.length === 0) return;

    const w = canvas.width;
    const h = canvas.height;
    const padding = { top: 20, right: 15, bottom: 35, left: 35 };
    const chartW = w - padding.left - padding.right;
    const chartH = h - padding.top - padding.bottom;

    ctx.clearRect(0, 0, w, h);

    // Y-axis labels
    ctx.fillStyle = '#9ca3af';
    ctx.font = '500 10px system-ui';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const val = i * 25;
      const y = padding.top + chartH - (val / 100) * chartH;
      ctx.fillText(`${val}`, padding.left - 6, y);
      ctx.strokeStyle = '#f3f4f6';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(w - padding.right, y);
      ctx.stroke();
    }

    // Threshold line
    const threshY = padding.top + chartH - (this.criteria.passThreshold / 100) * chartH;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(padding.left, threshY);
    ctx.lineTo(w - padding.right, threshY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ef4444';
    ctx.font = '600 9px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(`${this.criteria.passThreshold}%`, w - padding.right + 2, threshY);

    // Bars
    const barGap = 4;
    const maxBars = Math.min(doneResults.length, 20);
    const barW = Math.max(12, Math.min(30, (chartW - barGap * maxBars) / maxBars));
    const totalBarsW = maxBars * (barW + barGap) - barGap;
    const startX = padding.left + (chartW - totalBarsW) / 2;

    const sorted = [...doneResults].slice(0, maxBars);
    sorted.forEach((r, i) => {
      const x = startX + i * (barW + barGap);
      const barH = (r.score / 100) * chartH;
      const y = padding.top + chartH - barH;

      const grad = ctx.createLinearGradient(x, y, x, padding.top + chartH);
      if (r.score >= 70) {
        grad.addColorStop(0, '#22c55e');
        grad.addColorStop(1, '#86efac');
      } else if (r.score >= this.criteria.passThreshold) {
        grad.addColorStop(0, '#f59e0b');
        grad.addColorStop(1, '#fcd34d');
      } else {
        grad.addColorStop(0, '#ef4444');
        grad.addColorStop(1, '#fca5a5');
      }

      // Rounded top bar
      const radius = Math.min(4, barW / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + barW - radius, y);
      ctx.quadraticCurveTo(x + barW, y, x + barW, y + radius);
      ctx.lineTo(x + barW, padding.top + chartH);
      ctx.lineTo(x, padding.top + chartH);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Name label
      ctx.save();
      ctx.translate(x + barW / 2, padding.top + chartH + 6);
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = '#6b7280';
      ctx.font = '500 8px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(r.candidateName?.split(' ')[0] || 'N/A', 0, 0);
      ctx.restore();
    });
  }

  refreshCharts(): void {
    this.chartsDrawn = false;
    this.cdr.markForCheck();
    setTimeout(() => {
      this.drawCharts();
      this.chartsDrawn = true;
    });
  }

  get filteredResults(): ResumeResult[] {
    let list = this.results;
    if (this.filterMode === 'passed') list = list.filter(r => r.passed);
    if (this.filterMode === 'failed') list = list.filter(r => !r.passed);
    if (this.sortBy === 'score-desc') return [...list].sort((a, b) => b.score - a.score);
    if (this.sortBy === 'score-asc') return [...list].sort((a, b) => a.score - b.score);
    if (this.sortBy === 'name') return [...list].sort((a, b) => (a.candidateName || a.fileName).localeCompare(b.candidateName || b.fileName));
    return list;
  }

  get passedCount(): number { return this.results.filter(r => r.passed && r.status === 'done').length; }
  get failedCount(): number { return this.results.filter(r => !r.passed && r.status === 'done').length; }
  get doneCount(): number { return this.results.filter(r => r.status === 'done').length; }
  get aiModelStatus() { return this.aiService.modelStatus; }
  get aiModelProgress() { return this.aiService.modelProgress; }
  get zscModelStatus() { return this.aiService.zscModelStatus; }
  get zscModelProgress() { return this.aiService.zscModelProgress; }

  addRequiredSkill(): void {
    const skill = this.newRequiredSkill.trim();
    if (skill && !this.criteria.requiredSkills.includes(skill)) this.criteria.requiredSkills.push(skill);
    this.newRequiredSkill = '';
  }
  removeRequiredSkill(i: number): void { this.criteria.requiredSkills.splice(i, 1); }
  addPreferredSkill(): void {
    const skill = this.newPreferredSkill.trim();
    if (skill && !this.criteria.preferredSkills.includes(skill)) this.criteria.preferredSkills.push(skill);
    this.newPreferredSkill = '';
  }
  removePreferredSkill(i: number): void { this.criteria.preferredSkills.splice(i, 1); }

  async onFileDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.isDragOver = false;
    const files = event.dataTransfer?.files;
    if (files) await this.processFiles(Array.from(files));
  }
  onDragOver(event: DragEvent): void { event.preventDefault(); this.isDragOver = true; }
  onDragLeave(event: DragEvent): void { this.isDragOver = false; }
  async onFileSelect(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (input.files) { await this.processFiles(Array.from(input.files)); input.value = ''; }
  }

  applyPreset(preset: RolePreset): void {
    this.criteria = {
      requiredSkills: [...preset.criteria.requiredSkills],
      preferredSkills: [...preset.criteria.preferredSkills],
      minExperienceYears: preset.criteria.minExperienceYears,
      passThreshold: preset.criteria.passThreshold,
    };
    this.selectedPreset = preset.name;
    this.showPresets = false;
    this.jdParseResult = null;
    this.jdFileName = '';
    this.showToastMessage(`Applied "${preset.name}" preset`, 'success');
    this.cdr.markForCheck();
  }

  // ─── JD Upload ───

  async onJdFileSelect(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (input.files?.[0]) {
      await this.parseJdFile(input.files[0]);
      input.value = '';
    }
  }

  onJdDragOver(event: DragEvent): void { event.preventDefault(); this.jdIsDragOver = true; }
  onJdDragLeave(event: DragEvent): void { this.jdIsDragOver = false; }

  async onJdFileDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.jdIsDragOver = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) await this.parseJdFile(file);
  }

  private async parseJdFile(file: File): Promise<void> {
    const ext = file.name.split('.').pop()?.toLowerCase();
    const supported = ['pdf', 'docx', 'txt', 'doc', 'rtf'];
    if (!supported.includes(ext ?? '')) {
      this.showToastMessage(`Unsupported file type: .${ext}. Supported: ${supported.join(', ')}`, 'error');
      return;
    }

    this.jdParsing = true;
    this.jdFileName = file.name;
    this.cdr.markForCheck();

    try {
      const result = await this.jdParser.parseJd(file, this.useAi);
      this.jdParseResult = result;

      // Auto-apply the parsed JD as criteria
      this.criteria = this.jdParser.toCriteria(result);
      this.selectedPreset = '';
      this.showToastMessage(
        `JD parsed: ${result.requiredSkills.length} required + ${result.preferredSkills.length} preferred skills extracted`,
        'success'
      );
    } catch (e: any) {
      this.showToastMessage(`Failed to parse JD: ${e.message || 'Unknown error'}`, 'error');
      this.jdParseResult = null;
    } finally {
      this.jdParsing = false;
      this.cdr.markForCheck();
    }
  }

  clearJdPreset(): void {
    this.jdParseResult = null;
    this.jdFileName = '';
    this.cdr.markForCheck();
  }

  showToastMessage(message: string, type: 'success' | 'error' | 'info' = 'info'): void {
    this.toastMessage = message;
    this.toastType = type;
    this.showToast = true;
    this.cdr.markForCheck();
    setTimeout(() => { this.showToast = false; this.cdr.markForCheck(); }, 3000);
  }

  scheduleInterview(result: ResumeResult): void {
    this.scheduleCandidate = result;
    this.showScheduleModal = true;
    this.cdr.markForCheck();
  }

  confirmScheduleInterview(): void {
    if (!this.scheduleCandidate) return;
    const r = this.scheduleCandidate;
    this.candidateService.createCandidate(
      r.candidateName || r.fileName.replace(/\.[^.]+$/, ''),
      r.experienceYears ?? 0
    );
    this.showScheduleModal = false;
    this.showToastMessage(`${r.candidateName || r.fileName} added to interview pipeline`, 'success');
    this.scheduleCandidate = null;
    this.cdr.markForCheck();
  }

  cancelSchedule(): void {
    this.showScheduleModal = false;
    this.scheduleCandidate = null;
  }

  exportCsv(): void {
    const done = this.results.filter(r => r.status === 'done');
    if (done.length === 0) return;
    const headers = ['Candidate Name', 'File Name', 'Score', 'Passed', 'Seniority', 'Experience (Years)', 'Required Skills Found', 'Required Skills Missing', 'Preferred Skills Found', 'Screening Mode', 'Text Quality'];
    const rows = done.map(r => [
      r.candidateName, r.fileName, r.score, r.passed ? 'Yes' : 'No',
      r.seniorityLevel ?? 'N/A',
      r.experienceYears ?? 'N/A',
      r.skillsFound.join('; '), r.skillsMissing.join('; '), r.preferredFound.join('; '),
      r.screeningMode, r.textQuality
    ]);
    const csv = [headers, ...rows].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ATS_Screening_Results_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.showToastMessage(`Exported ${done.length} results to CSV`, 'success');
  }

  private startTimer(): void {
    this.processingStartTime = Date.now();
    this.processingElapsed = '0.0s';
    this.timerInterval = setInterval(() => {
      const elapsed = (Date.now() - this.processingStartTime) / 1000;
      this.processingElapsed = elapsed < 60 ? `${elapsed.toFixed(1)}s` : `${Math.floor(elapsed / 60)}m ${Math.round(elapsed % 60)}s`;
      this.cdr.markForCheck();
    }, 100);
  }

  private stopTimer(): void {
    if (this.timerInterval) { clearInterval(this.timerInterval); this.timerInterval = null; }
  }

  get avgScore(): number {
    const done = this.results.filter(r => r.status === 'done');
    return done.length > 0 ? Math.round(done.reduce((s, r) => s + r.score, 0) / done.length) : 0;
  }

  get topMissingSkills(): { skill: string; count: number }[] {
    const counts: Record<string, number> = {};
    this.results.filter(r => r.status === 'done').forEach(r => r.skillsMissing.forEach(s => { counts[s] = (counts[s] || 0) + 1; }));
    return Object.entries(counts).map(([skill, count]) => ({ skill, count })).sort((a, b) => b.count - a.count).slice(0, 5);
  }

  async toggleAi(): Promise<void> {
    if (!this.useAi) {
      if (this.aiService.modelStatus !== 'ready' && this.aiService.modelStatus !== 'loading') {
        try {
          this.cdr.markForCheck();
          // Load both models in parallel
          const loads: Promise<void>[] = [this.aiService.loadModel()];
          if (this.aiService.zscModelStatus !== 'ready' && this.aiService.zscModelStatus !== 'loading') {
            loads.push(this.aiService.loadZscModel());
          }
          await Promise.all(loads);
          this.cdr.markForCheck();
        } catch { return; }
      }
      this.useAi = true;
    } else {
      this.useAi = false;
    }
    this.cdr.markForCheck();
  }

  async processFiles(files: File[]): Promise<void> {
    this.processing = true;
    this.processedCount = 0;
    this.processingCount = 0;
    this.chartsDrawn = false;
    this.startTimer();
    this.cdr.markForCheck();

    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'zip') {
        try {
          const entries = await this.atsService.extractFilesFromZip(file);
          this.processingCount += entries.length;
          this.cdr.markForCheck();
          for (const entry of entries) {
            this.results.push(this.createPlaceholder(entry.name, entry.data));
          }
          this.cdr.markForCheck();
          for (const result of this.results.filter(r => r.status === 'pending')) {
            await this.runAgentPipeline(result);
            this.processedCount++;
            this.cdr.markForCheck();
          }
        } catch (e: any) {
          this.showToastMessage(`Failed to extract ZIP: ${file.name}`, 'error');
        }
      } else if (['pdf', 'docx', 'txt'].includes(ext ?? '')) {
        this.processingCount++;
        const fileData = new Uint8Array(await file.arrayBuffer());
        const result = this.createPlaceholder(file.name, fileData);
        this.results.push(result);
        this.cdr.markForCheck();
        await this.runAgentPipeline(result, file);
        this.processedCount++;
        this.cdr.markForCheck();
      } else {
        this.showToastMessage(`Unsupported file type: ${file.name}`, 'error');
      }
    }
    this.processing = false;
    this.activeResult = null;
    this.stopTimer();
    if (this.processedCount > 0) {
      this.showToastMessage(`Screened ${this.processedCount} resume${this.processedCount > 1 ? 's' : ''} in ${this.processingElapsed}`, 'success');
    }
    this.refreshCharts();
    this.cdr.markForCheck();
  }

  private createPlaceholder(fileName: string, fileData: Uint8Array): ResumeResult {
    return {
      fileName, fileData, candidateName: '', extractedText: '', cleanedText: '',
      skillsFound: [], skillsMissing: [], preferredFound: [],
      experienceYears: null, score: 0, passed: false, manualOverride: false,
      textQuality: 'unknown', screeningMode: this.useAi ? 'ai' : 'keyword',
      agents: createAgentStates(), status: 'pending',
    };
  }

  private async runAgentPipeline(result: ResumeResult, originalFile?: File): Promise<void> {
    result.status = 'processing';
    this.activeResult = result;
    this.cdr.markForCheck();
    await this.tick();

    try {
      // ─── AGENT 1: Parser ───
      await this.runParser(result, originalFile);

      // ─── AGENT 2: Evaluator (Keyword + AI combined) ───
      await this.runEvaluator(result);

      // ─── AGENT 3: Summarizer ───
      await this.runSummarizer(result);

      // ─── AGENT 4: Decision ───
      await this.runDecision(result);

      result.status = 'done';
    } catch (e: any) {
      result.status = 'error';
      result.error = e.message || 'Pipeline failed';
    }
    this.cdr.markForCheck();
  }

  // ─── AGENT 1: Parser ───
  private async runParser(result: ResumeResult, originalFile?: File): Promise<void> {
    const agent = this.getAgent(result, 'parser');
    agent.status = 'working';
    this.log(agent, 'info', 'Extracting text from ' + result.fileName + '...');
    this.cdr.markForCheck();
    await this.tick();

    let text: string;
    if (originalFile) {
      text = await this.atsService.extractTextFromFile(originalFile);
    } else {
      const blob = new Blob([result.fileData.buffer as ArrayBuffer]);
      const file = new File([blob], result.fileName);
      text = await this.atsService.extractTextFromFile(file);
    }
    result.extractedText = text;
    agent.progress = 40;
    this.log(agent, 'info', `Extracted ${text.length} characters, ${text.split(/\s+/).length} words`);
    this.cdr.markForCheck();
    await this.tick();

    // Clean & normalize
    result.candidateName = this.atsService.extractCandidateName(text, result.fileName);
    this.log(agent, 'info', `Candidate identified: ${result.candidateName}`);
    agent.progress = 70;
    this.cdr.markForCheck();
    await this.tick();

    // Assess quality
    const cleaned = (this.atsService as any).normalizeText(text);
    result.cleanedText = cleaned;
    result.textQuality = (this.atsService as any).assessTextQuality(cleaned);
    this.log(agent, result.textQuality === 'poor' ? 'warn' : 'success',
      `Text quality: ${result.textQuality.toUpperCase()}` + (result.textQuality === 'poor' ? ' — may affect accuracy' : ''));
    agent.progress = 100;
    agent.status = 'done';
    agent.result = `${text.split(/\s+/).length} words · Quality: ${result.textQuality}`;
    this.cdr.markForCheck();
    await this.tick();
  }

  // ─── AGENT 2: Evaluator ───
  private async runEvaluator(result: ResumeResult): Promise<void> {
    const agent = this.getAgent(result, 'evaluator');
    agent.status = 'working';
    this.log(agent, 'info', 'Starting keyword-based skill matching...');
    this.cdr.markForCheck();
    await this.tick();

    // Keyword screening (always runs)
    const kw = this.atsService.screenResume(result.extractedText, this.criteria);
    agent.progress = 40;
    this.log(agent, 'info', `Keyword scan: found ${kw.skillsFound.length}/${this.criteria.requiredSkills.length} required skills`);
    this.cdr.markForCheck();
    await this.tick();

    let aiResult: any = null;
    // AI screening (if enabled & ready)
    if (this.useAi && this.aiService.modelStatus === 'ready') {
      this.log(agent, 'info', '🧠 Running AI semantic analysis...');
      this.cdr.markForCheck();
      await this.tick();
      try {
        aiResult = await this.aiService.screenResume(result.extractedText, this.criteria);
        agent.progress = 80;
        this.log(agent, 'info', `AI scan: found ${aiResult.skillsFound.length}/${this.criteria.requiredSkills.length} required skills`);
        this.cdr.markForCheck();
        await this.tick();
      } catch (e: any) {
        this.log(agent, 'warn', 'AI scan failed, using keyword results only');
      }
    }

    // ── Merge results: union of keyword + AI findings ──
    const allRequired = new Set([...kw.skillsFound, ...(aiResult?.skillsFound ?? [])]);
    const allPreferred = new Set([...kw.preferredFound, ...(aiResult?.preferredFound ?? [])]);
    result.skillsFound = [...allRequired];
    result.skillsMissing = this.criteria.requiredSkills.filter(s => !allRequired.has(s));
    result.preferredFound = [...allPreferred];
    result.experienceYears = kw.experienceYears ?? aiResult?.experienceYears ?? null;
    result.textQuality = kw.textQuality;

    // Calculate combined score
    const reqScore = this.criteria.requiredSkills.length > 0
      ? (result.skillsFound.length / this.criteria.requiredSkills.length) * 60 : 60;
    const prefScore = this.criteria.preferredSkills.length > 0
      ? (result.preferredFound.length / this.criteria.preferredSkills.length) * 20 : 0;
    let expScore = 0;
    if (result.experienceYears !== null) {
      if (result.experienceYears >= this.criteria.minExperienceYears) expScore = 20;
      else if (result.experienceYears >= this.criteria.minExperienceYears - 1) expScore = 10;
    }
    result.score = Math.round(reqScore + prefScore + expScore);
    result.screeningMode = aiResult ? 'ai' : 'keyword';

    if (aiResult && allRequired.size > kw.skillsFound.length) {
      const extra = [...allRequired].filter(s => !kw.skillsFound.includes(s));
      this.log(agent, 'success', `AI found ${extra.length} additional skills: ${extra.join(', ')}`);
    }

    agent.progress = 100;
    agent.status = 'done';
    agent.result = `Score: ${result.score}% · ${result.skillsFound.length} skills matched`;
    this.log(agent, 'success', `Combined score: ${result.score}%`);
    this.cdr.markForCheck();
    await this.tick();
  }

  // ─── AGENT 3: Summarizer ───
  private async runSummarizer(result: ResumeResult): Promise<void> {
    const agent = this.getAgent(result, 'summarizer');
    agent.status = 'working';
    this.log(agent, 'info', 'Generating candidate brief...');
    this.cdr.markForCheck();
    await this.tick();

    // ── Zero-Shot Seniority Classification ──
    if (this.useAi && this.aiService.zscModelStatus === 'ready') {
      this.log(agent, 'info', '🧠 Classifying seniority level...');
      this.cdr.markForCheck();
      await this.tick();
      try {
        const seniority = await this.aiService.classifySeniority(result.extractedText);
        result.seniorityLevel = seniority.label as ResumeResult['seniorityLevel'];
        result.seniorityConfidence = seniority.confidence;
        agent.progress = 30;
        this.log(agent, 'success', `Seniority: ${seniority.label} (${seniority.confidence}% confidence)`);
        this.cdr.markForCheck();
        await this.tick();
      } catch (e: any) {
        this.log(agent, 'warn', 'Seniority classification failed — skipping');
      }
    }

    // ── Extractive Summarization ──
    if (this.useAi && this.aiService.modelStatus === 'ready') {
      this.log(agent, 'info', '🧠 Running AI extractive summarization...');
      this.cdr.markForCheck();
      await this.tick();
      try {
        const summaryResult = await this.aiService.generateExtractSummary(
          result.extractedText, this.criteria, 5
        );
        agent.progress = 70;
        this.log(agent, 'info', `Extracted ${summaryResult.topSentences.length} key sentences from resume`);
        this.cdr.markForCheck();
        await this.tick();

        // Build final summary combining structured data + AI extraction
        const parts: string[] = [];
        if (result.candidateName) parts.push(`${result.candidateName}`);
        if (result.seniorityLevel) parts.push(`is a ${result.seniorityLevel} professional`);
        if (result.experienceYears !== null) parts.push(`with ${result.experienceYears} years of experience`);
        parts.push('.');

        if (summaryResult.summary) {
          parts.push(`\n\nKey highlights: ${summaryResult.summary}`);
        }

        if (result.skillsFound.length > 0) parts.push(`\n\nMatched skills: ${result.skillsFound.join(', ')}.`);
        if (result.skillsMissing.length > 0) parts.push(`Missing: ${result.skillsMissing.join(', ')}.`);
        if (result.preferredFound.length > 0) parts.push(`Bonus: ${result.preferredFound.join(', ')}.`);

        const strength = result.score >= 75 ? 'Strong' : result.score >= 50 ? 'Average' : 'Weak';
        parts.push(`\n\nOverall: ${strength} candidate (${result.score}%).`);

        result.aiSummary = parts.join(' ').replace(/ \./g, '.').trim();
        this.log(agent, 'success', 'AI-enriched summary generated');
      } catch (e: any) {
        this.log(agent, 'warn', 'AI summarization failed, using template summary');
        result.aiSummary = this.buildTemplateSummary(result);
      }
    } else {
      result.aiSummary = this.buildTemplateSummary(result);
    }

    agent.progress = 100;
    agent.status = 'done';
    const strength = result.score >= 75 ? 'Strong' : result.score >= 50 ? 'Average' : 'Weak';
    const seniorityTag = result.seniorityLevel ? ` · ${result.seniorityLevel}` : '';
    agent.result = `${strength} candidate${seniorityTag}`;
    this.log(agent, 'success', 'Candidate brief ready');
    this.cdr.markForCheck();
    await this.tick();
  }

  /** Fallback template summary when AI is not available */
  private buildTemplateSummary(result: ResumeResult): string {
    const parts: string[] = [];
    if (result.candidateName) parts.push(`${result.candidateName}`);
    if (result.experienceYears !== null) parts.push(`has ${result.experienceYears} years of experience`);
    if (result.skillsFound.length > 0) parts.push(`with expertise in ${result.skillsFound.join(', ')}`);
    if (result.skillsMissing.length > 0) parts.push(`Missing: ${result.skillsMissing.join(', ')}`);
    if (result.preferredFound.length > 0) parts.push(`Bonus skills: ${result.preferredFound.join(', ')}`);

    const strength = result.score >= 75 ? 'Strong' : result.score >= 50 ? 'Average' : 'Weak';
    parts.push(`Overall: ${strength} candidate (${result.score}%)`);

    return parts.join('. ') + '.';
  }

  // ─── AGENT 4: Decision ───
  private async runDecision(result: ResumeResult): Promise<void> {
    const agent = this.getAgent(result, 'decision');
    agent.status = 'working';
    this.log(agent, 'info', `Evaluating against ${this.criteria.passThreshold}% threshold...`);
    this.cdr.markForCheck();
    await this.tick();

    result.passed = result.score >= this.criteria.passThreshold;

    // Generate reasoning
    const reasons: string[] = [];
    const reqRatio = this.criteria.requiredSkills.length > 0
      ? Math.round((result.skillsFound.length / this.criteria.requiredSkills.length) * 100) : 100;
    reasons.push(`Required skills: ${result.skillsFound.length}/${this.criteria.requiredSkills.length} (${reqRatio}%)`);
    if (result.skillsMissing.length > 0) reasons.push(`Missing: ${result.skillsMissing.join(', ')}`);
    if (result.experienceYears !== null) {
      const meetsExp = result.experienceYears >= this.criteria.minExperienceYears;
      reasons.push(`Experience: ${result.experienceYears} years ${meetsExp ? '✓' : '✗'} (need ${this.criteria.minExperienceYears})`);
    } else {
      reasons.push('Experience: Not detected');
    }
    reasons.push(`Score: ${result.score}% ${result.passed ? '≥' : '<'} ${this.criteria.passThreshold}% threshold`);

    result.decisionReason = reasons.join(' · ');

    agent.progress = 100;
    agent.status = 'done';
    agent.result = result.passed ? '✅ PASSED' : '❌ FAILED';
    this.log(agent, result.passed ? 'success' : 'warn',
      `Verdict: ${result.passed ? 'PASSED' : 'FAILED'} — ${result.score}%`);
    this.cdr.markForCheck();
    await this.tick();
  }

  private getAgent(result: ResumeResult, id: string): AgentState {
    return result.agents.find(a => a.id === id)!;
  }

  private log(agent: AgentState, type: 'info' | 'success' | 'warn' | 'error', message: string): void {
    agent.logs.push({ timestamp: Date.now(), message, type });
  }

  private tick(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 80));
  }

  toggleExpand(index: number): void {
    this.expandedIndex = this.expandedIndex === index ? null : index;
  }

  async downloadPassedZip(): Promise<void> {
    const blob = await this.atsService.createPassedZip(this.results);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Passed_Resumes_${new Date().toISOString().split('T')[0]}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  }

  clearAll(): void {
    this.showConfirmClear = true;
    this.cdr.markForCheck();
  }

  confirmClearAll(): void {
    this.results = [];
    this.expandedIndex = null;
    this.filterMode = 'all';
    this.activeResult = null;
    this.showConfirmClear = false;
    this.chartsDrawn = false;
    this.showToastMessage('All results cleared', 'info');
    this.cdr.markForCheck();
  }

  cancelClear(): void {
    this.showConfirmClear = false;
    this.cdr.markForCheck();
  }

  getScoreClass(score: number): string {
    if (score >= 70) return 'score-high';
    if (score >= this.criteria.passThreshold) return 'score-mid';
    return 'score-low';
  }

  resetCriteria(): void {
    this.criteria = { ...DEFAULT_CRITERIA, requiredSkills: [...DEFAULT_CRITERIA.requiredSkills], preferredSkills: [...DEFAULT_CRITERIA.preferredSkills] };
  }

  toggleOverride(result: ResumeResult): void {
    result.passed = !result.passed;
    result.manualOverride = true;
    this.cdr.markForCheck();
  }

  async recheckAll(): Promise<void> {
    const doneResults = this.results.filter(r => r.status === 'done' && r.extractedText);
    if (doneResults.length === 0) return;
    this.processing = true;
    this.processedCount = 0;
    this.processingCount = doneResults.length;
    this.cdr.markForCheck();

    for (const result of doneResults) {
      result.agents = createAgentStates();
      result.status = 'processing';
      this.activeResult = result;
      this.cdr.markForCheck();

      // Skip parser (text already extracted), re-run evaluator → summarizer → decision
      const parser = this.getAgent(result, 'parser');
      parser.status = 'done'; parser.progress = 100;
      parser.result = 'Using cached text';
      parser.logs = [{ timestamp: Date.now(), message: 'Text already extracted — skipping', type: 'info' }];

      await this.runEvaluator(result);
      await this.runSummarizer(result);
      await this.runDecision(result);

      if (result.manualOverride) result.passed = result.passed; // keep manual
      result.status = 'done';
      this.processedCount++;
      this.cdr.markForCheck();
    }

    this.processing = false;
    this.activeResult = null;
    this.refreshCharts();
    this.cdr.markForCheck();
  }
}
