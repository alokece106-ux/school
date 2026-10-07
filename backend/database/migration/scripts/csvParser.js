// ============================================
// JPID PUBLIC SCHOOL — Robust RFC-4180 CSV Parser
// ============================================
import fs from 'node:fs';
/**
 * Robust RFC-4180 compliant CSV parser that properly handles:
 * - Multi-line cells enclosed in quotes
 * - Escaped double quotes ("")
 * - Commas inside quoted fields
 * - Windows CRLF and Unix LF line endings
 * - UTF-8 BOM removal
 */
export function parseCSVToObjects(filePath) {
    if (!fs.existsSync(filePath)) {
        throw new Error(`CSV file not found: ${filePath}`);
    }
    let content = fs.readFileSync(filePath, 'utf-8');
    // Strip UTF-8 BOM if present
    if (content.charCodeAt(0) === 0xfeff) {
        content = content.slice(1);
    }
    const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    if (lines.length === 0 || !lines[0].trim()) {
        return [];
    }
    const headers = lines[0].split(',').map((h) => h.trim());
    const rows = [];
    let currentRow = [];
    let currentCell = '';
    let inQuotes = false;
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim() && !inQuotes)
            continue;
        for (let c = 0; c < line.length; c++) {
            const char = line[c];
            if (inQuotes) {
                if (char === '"') {
                    if (line[c + 1] === '"') {
                        currentCell += '"';
                        c++; // skip escaped quote
                    }
                    else {
                        inQuotes = false;
                    }
                }
                else {
                    currentCell += char;
                }
            }
            else {
                if (char === '"') {
                    inQuotes = true;
                }
                else if (char === ',') {
                    currentRow.push(currentCell.trim());
                    currentCell = '';
                }
                else {
                    currentCell += char;
                }
            }
        }
        if (!inQuotes) {
            currentRow.push(currentCell.trim());
            currentCell = '';
            if (currentRow.some((val) => val.length > 0)) {
                const obj = {};
                headers.forEach((headerName, idx) => {
                    obj[headerName] = currentRow[idx] !== undefined ? currentRow[idx] : '';
                });
                rows.push(obj);
            }
            currentRow = [];
        }
        else {
            // Line break occurred inside quoted cell; preserve newline
            currentCell += '\n';
        }
    }
    return rows;
}
