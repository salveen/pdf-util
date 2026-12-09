<script lang="ts">
	import { compressPdf, type Level } from '$lib/compress';
	import { MAX_FILES, MAX_TOTAL_BYTES, addPdfs, compressedName, uniqueNames } from '$lib/batch';
	import { downloadBlob, downloadZip, formatSize } from '$lib/pdf';

	type Outcome = { name: string; original: number } & (
		| { ok: true; data: Uint8Array }
		| { ok: false; error: string }
	);

	let files = $state<File[]>([]);
	let notes = $state<string[]>([]);
	let level = $state<Level>('MEDIUM');
	let singleName = $state('compressed.pdf');
	let zipName = $state('compressed_pdfs.zip');
	let processing = $state(false);
	let progress = $state(0);
	let outcomes = $state<Outcome[]>([]);
	// the level that produced `outcomes`, so the advice matches what was run
	let ranAt = $state<Level>('MEDIUM');
	let dragover = $state(false);

	const totalSize = $derived(files.reduce((n, f) => n + f.size, 0));
	const done = $derived(outcomes.filter((o) => o.ok));
	const failed = $derived(outcomes.filter((o) => !o.ok));
	const before = $derived(done.reduce((n, o) => n + o.original, 0));
	const after = $derived(done.reduce((n, o) => n + (o.ok ? o.data.length : 0), 0));
	const reduction = $derived(before ? ((before - after) / before) * 100 : 0);

	const descriptions: Record<Level, string> = {
		LOW: 'Lossless: removes hidden data, leftovers and duplicates; images untouched',
		MEDIUM: 'Balanced: images recompressed at 75% JPEG quality, capped at 2000 px',
		HIGH: 'Aggressive: images capped at 1500 px and recompressed, some quality loss',
		EXTREME: 'Maximum: images capped at 1000 px, visible quality loss'
	};

	function percent(value: number) {
		if (value <= 0) return 'none';
		return value < 0.1 ? 'under 0.1%' : `${value.toFixed(1)}%`;
	}

	function add(incoming: File[]) {
		const added = addPdfs(files, incoming);
		files = added.files;
		notes = added.notes;
		if (files.length === 1) singleName = compressedName(files[0].name);
		outcomes = [];
	}

	function handleFiles(event: Event) {
		const input = event.target as HTMLInputElement;
		if (input.files) add(Array.from(input.files));
		input.value = '';
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		dragover = false;
		if (event.dataTransfer?.files) add(Array.from(event.dataTransfer.files));
	}

	function removeFile(index: number) {
		files = files.filter((_, i) => i !== index);
		if (files.length === 1) singleName = compressedName(files[0].name);
		notes = [];
		outcomes = [];
	}

	function clearAll() {
		files = [];
		notes = [];
		outcomes = [];
	}

	async function doCompress() {
		if (!files.length) return;
		processing = true;
		outcomes = [];
		progress = 0;
		ranAt = level;
		const batch = [...files];
		const names =
			batch.length === 1
				? [withExt(singleName, '.pdf')]
				: uniqueNames(batch.map((f) => compressedName(f.name)));
		const results: Outcome[] = [];
		try {
			// One at a time: each file is fully loaded and its images decoded while it is worked
			// on, so running them side by side would multiply the memory a batch needs.
			for (let i = 0; i < batch.length; i++) {
				progress = i;
				// let the progress line paint before the next file blocks the page
				await new Promise((resolve) => setTimeout(resolve, 0));
				const file = batch[i];
				try {
					const data = await compressPdf(file, level);
					results.push({ name: names[i], original: file.size, ok: true, data });
				} catch (e: unknown) {
					// one bad file should not cost the rest of the batch
					const error = e instanceof Error ? e.message : String(e);
					results.push({ name: names[i], original: file.size, ok: false, error });
				}
			}
		} finally {
			outcomes = results;
			processing = false;
		}
	}

	function withExt(name: string, ext: string) {
		const trimmed = name.trim() || `compressed${ext}`;
		return trimmed.toLowerCase().endsWith(ext) ? trimmed : trimmed + ext;
	}

	function downloadOne(outcome: Outcome) {
		if (outcome.ok) downloadBlob(outcome.data, outcome.name);
	}

	async function downloadAll() {
		const entries = done.flatMap((o) => (o.ok ? [{ name: o.name, data: o.data }] : []));
		await downloadZip(entries, withExt(zipName, '.zip'));
	}
</script>

<h3 class="section-header">Compress PDFs</h3>
<p class="section-desc">
	Shrink one PDF or up to {MAX_FILES} at once. Every level removes hidden metadata, leftovers
	from earlier edits and duplicate objects; higher levels also recompress images.
</p>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="upload-area"
	class:dragover
	ondragover={(e) => {
		e.preventDefault();
		dragover = true;
	}}
	ondragleave={() => (dragover = false)}
	ondrop={handleDrop}
>
	<div class="upload-icon">📄</div>
	<div class="upload-text">Drop PDF file(s) here or <span>click to browse</span></div>
	<div class="form-hint">
		Up to {MAX_FILES} files, {MAX_TOTAL_BYTES / 1048576} MB in total
	</div>
	<input type="file" accept=".pdf,application/pdf" multiple onchange={handleFiles} disabled={processing} />
</div>

{#each notes as note}
	<div class="alert-info" style="margin-top: 0.75rem;">{note}</div>
{/each}

{#if files.length > 0}
	<div class="file-list-container">
		<div class="file-list-header">
			<strong>{files.length} of {MAX_FILES} file(s)</strong>
			<span class="reorder-hint"> — {formatSize(totalSize)} in total</span>
			<button class="remove-btn" style="float: right;" onclick={clearAll} disabled={processing} title="Remove all">
				✕
			</button>
		</div>
		{#each files as file, i (file)}
			<div class="file-item">
				<span class="file-number">{i + 1}</span>
				<span class="file-name">{file.name}</span>
				<span class="file-size">{formatSize(file.size)}</span>
				<div class="file-actions">
					<button class="remove-btn" onclick={() => removeFile(i)} disabled={processing} title="Remove">✕</button>
				</div>
			</div>
		{/each}
	</div>

	<div class="form-group">
		<label class="form-label" for="compress-level">Compression Level</label>
		<select id="compress-level" class="form-select" bind:value={level} disabled={processing}>
			<option value="LOW">Low</option>
			<option value="MEDIUM">Medium</option>
			<option value="HIGH">High</option>
			<option value="EXTREME">Extreme</option>
		</select>
		<div class="form-hint">{descriptions[level]}</div>
	</div>

	{#if files.length === 1}
		<div class="form-group">
			<label class="form-label" for="compress-output">Output filename</label>
			<input id="compress-output" class="form-input" type="text" bind:value={singleName} />
		</div>
	{:else}
		<div class="form-group">
			<label class="form-label" for="compress-zip">ZIP filename</label>
			<input id="compress-zip" class="form-input" type="text" bind:value={zipName} />
			<div class="form-hint">Each file is saved as its own name plus “_compressed”.</div>
		</div>
	{/if}

	<button class="btn-primary" onclick={doCompress} disabled={processing}>
		{#if processing}<span class="spinner"></span>{/if}
		{#if processing && files.length > 1}
			Compressing {progress + 1} of {files.length}…
		{:else}
			Compress {files.length === 1 ? 'PDF' : `${files.length} PDFs`}
		{/if}
	</button>
{/if}

{#if outcomes.length}
	<div style="margin-top: 1rem;">
		{#if !done.length}
			<div class="alert-error">
				{#if outcomes.length === 1 && !outcomes[0].ok}
					Error compressing PDF: {outcomes[0].error}
				{:else}
					None of the files could be compressed.
				{/if}
			</div>
		{:else}
			{#if after < before}
				<div class="alert-success">
					✓ Compressed {done.length} file{done.length === 1 ? '' : 's'}, with hidden data removed
				</div>
			{:else}
				<!-- The download is still the cleaned copy: handing back the original would hand
				     back its hidden data too. -->
				<div class="alert-info">
					No smaller at this level: {ranAt === 'LOW'
						? 'Low leaves images untouched, so try Medium.'
						: 'the images are already compact, or of a kind left as they are so their colours stay exact.'}
					The download is a cleaned copy, with hidden data removed.
				</div>
			{/if}
			<div class="metrics-row">
				<div class="metric-card">
					<div class="metric-label">Original Size</div>
					<div class="metric-value">{formatSize(before)}</div>
				</div>
				<div class="metric-card">
					<div class="metric-label">Compressed Size</div>
					<div class="metric-value">{formatSize(after)}</div>
				</div>
				<div class="metric-card">
					<div class="metric-label">Reduction</div>
					<div class="metric-value">{percent(reduction)}</div>
				</div>
			</div>
		{/if}

		{#if outcomes.length === 1}
			{#if outcomes[0].ok}
				<button class="btn-download" onclick={() => downloadOne(outcomes[0])}>
					{after < before ? 'Download Compressed PDF' : 'Download Cleaned PDF'}
				</button>
			{/if}
		{:else}
			<div class="file-list-container">
				{#each outcomes as outcome, i (i)}
					<div class="file-item">
						<span class="file-number">{i + 1}</span>
						<span class="file-name">{outcome.name}</span>
						{#if outcome.ok}
							<span class="file-size">
								{formatSize(outcome.original)} → {formatSize(outcome.data.length)}
								({percent(((outcome.original - outcome.data.length) / outcome.original) * 100)})
							</span>
							<div class="file-actions">
								<button class="move-btn" onclick={() => downloadOne(outcome)} title="Download">⬇</button>
							</div>
						{:else}
							<span class="file-size" style="color: var(--red);" title={outcome.error}>
								Failed: {outcome.error}
							</span>
						{/if}
					</div>
				{/each}
			</div>
			{#if failed.length && done.length}
				<div class="alert-info">
					{failed.length} file{failed.length === 1 ? '' : 's'} could not be compressed; the rest
					are ready.
				</div>
			{/if}
			{#if done.length}
				<button class="btn-download" onclick={downloadAll}>
					Download {done.length === 1 ? '1 file' : `all ${done.length} files`} as ZIP
				</button>
			{/if}
		{/if}
	</div>
{/if}
