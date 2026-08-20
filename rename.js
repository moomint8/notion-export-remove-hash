#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const TARGET_DIR = path.join(__dirname, 'target');

// 노션 export 파일명 패턴: "{원 페이지명} {32자리 소문자 16진수 해시}(_all)?.{확장자}"
const FILE_PATTERN = /^(.+?)\s+([0-9a-f]{32})(_all)?\.([^.\s]+)$/;
const DATE_ARG_PATTERN = /^\d{6}$/;

function resolveDateArg() {
  const arg = process.argv[2];
  if (arg !== undefined) {
    if (!DATE_ARG_PATTERN.test(arg)) {
      console.error(`[오류] yymmdd 인자 형식이 올바르지 않습니다: "${arg}" (6자리 숫자여야 합니다. 예: 260819)`);
      process.exit(1);
    }
    return arg;
  }
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const today = yy + mm + dd;
  console.log(`[안내] yymmdd 인자가 없어 오늘 날짜(${today})를 사용합니다.`);
  return today;
}

function collectFiles(rootDir) {
  if (!fs.existsSync(rootDir)) {
    fs.mkdirSync(rootDir, { recursive: true });
    console.log(`[안내] target 폴더가 없어 새로 생성했습니다: ${rootDir}`);
    return [];
  }
  const entries = fs.readdirSync(rootDir, { withFileTypes: true, recursive: true });
  const files = [];
  for (const entry of entries) {
    if (entry.isFile()) {
      files.push(path.join(entry.parentPath, entry.name));
    }
  }
  return files;
}

function buildNewName(filename, yymmdd) {
  const m = FILE_PATTERN.exec(filename);
  if (!m) return null;
  const [, base, , allFlag, ext] = m;
  return allFlag
    ? `${base}_all_${yymmdd}.${ext}`
    : `${base}_${yymmdd}.${ext}`;
}

function main() {
  const yymmdd = resolveDateArg();
  const files = collectFiles(TARGET_DIR);

  if (files.length === 0) {
    console.log('target 폴더에 처리할 파일이 없습니다.');
    return;
  }

  const stats = { renamed: 0, skippedPattern: 0, failed: [] };

  for (const fullPath of files) {
    const dir = path.dirname(fullPath);
    const base = path.basename(fullPath);
    const newName = buildNewName(base, yymmdd);
    const relOriginal = path.relative(TARGET_DIR, fullPath);

    if (newName === null) {
      stats.skippedPattern++;
      continue; // 해시 패턴 불일치 -> 손대지 않고 그대로 둠
    }

    const newPath = path.join(dir, newName);
    const relNew = path.relative(TARGET_DIR, newPath);

    if (fs.existsSync(newPath)) {
      stats.failed.push({
        original: relOriginal,
        target: relNew,
        reason: '동일한 이름의 파일이 이미 존재함 (충돌)',
      });
      continue;
    }

    try {
      fs.renameSync(fullPath, newPath);
      stats.renamed++;
      console.log(`[변경] ${relOriginal}  ->  ${newName}`);
    } catch (err) {
      stats.failed.push({ original: relOriginal, target: relNew, reason: err.message });
    }
  }

  console.log('\n===== 처리 결과 =====');
  console.log(`변경 완료      : ${stats.renamed}개`);
  console.log(`패턴 불일치 건너뜀 : ${stats.skippedPattern}개`);
  console.log(`실패          : ${stats.failed.length}개`);

  if (stats.failed.length > 0) {
    console.log('\n--- 실패 목록 (수동 확인 필요) ---');
    for (const f of stats.failed) {
      console.log(`  - ${f.original}`);
      console.log(`    -> ${f.target}`);
      console.log(`    사유: ${f.reason}`);
    }
  }
}

main();