/**
 * Google Apps Script Backend untuk:
 * "Portal Belajar & Evaluasi SD Negeri 1 Dauh Waru · Kelas 5"
 * Spreadsheet: "Ruang Belajar & Evaluasi Kelas 5"
 * Folder Drive Foto GASING: "Hasil GASING Kelas 5"
 */

var SHEET_SCHEMAS = {
  Materi: ['id_materi', 'mapel', 'judul', 'ringkasan', 'isi_materi', 'semester', 'link_materi'],
  BankSoal: [
    'id_soal',
    'jenis_tes',
    'paket',
    'mapel',
    'tipe_soal',
    'pertanyaan',
    'opsi_a',
    'opsi_b',
    'opsi_c',
    'opsi_d',
    'kunci',
    'bobot',
    'pembahasan',
    'token',
  ],
  HasilUjian: [
    'timestamp',
    'nama_siswa',
    'no_absen',
    'tanggal_lahir',
    'jenis_tes',
    'paket',
    'mapel',
    'skor',
    'status',
    'pelanggaran',
    'detail_jawaban',
    'skor_otomatis',
    'skor_uraian',
    'catatan_guru',
  ],
  KisiKisi: [
    'id_kisi',
    'mapel',
    'jenis_tes',
    'paket',
    'cp_tp',
    'materi_pokok',
    'indikator',
    'bentuk_soal',
    'nomor_soal',
  ],
  Pengaturan: ['kunci_pengaturan', 'nilai'],
  SoalGasing: ['id_soal', 'judul_latihan', 'pertanyaan', 'gambar_soal', 'bobot', 'status_aktif'],
  HasilGasing: [
    'timestamp',
    'nama_siswa',
    'no_absen',
    'tanggal_lahir',
    'id_soal',
    'link_foto_kerja',
    'skor',
    'catatan_guru',
    'status',
    'link_foto_koreksi',
    'tgl_diperiksa',
  ],
  Data_Siswa: ['nis_absen', 'nama_siswa', 'jenis_kelamin'],
  Administrasi_Guru: [
    'ID',
    'Tanggal',
    'Judul_Dokumen',
    'Tahun_Pelajaran',
    'Semester',
    'Kategori',
    'URL_Drive',
    'Catatan',
  ],
};

var GASING_FOLDER_NAME = 'Hasil GASING Kelas 5';
var GASING_CORRECTED_SUBFOLDER_NAME = 'Hasil GASING Terkoreksi';
var ROOT_DRIVE_FOLDER_NAME = 'WEB SD 1 DAUHWARU';
var ADMIN_SUBFOLDER_NAME = 'Administrasi_Guru';
var ADMIN_MAIN_FOLDER_ID = '1oUnKmacry30lmv9YcHMl9_cslUUlGxtR';

function getOrCreateSheet(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  var headers = SHEET_SCHEMAS[sheetName];
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    if (headers && headers.length > 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    }
    if (sheetName === 'Pengaturan') {
      sheet.appendRow(['pin_guru', '123456']);
      sheet.appendRow(['akses_kunci_siswa', 'true']);
      sheet.appendRow(['mode_keamanan_ketat', 'false']);
      sheet.appendRow(['kktp', '75']);
    }
  } else if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sheet;
}

function resolveSoalGasingSheetName(ss) {
  var candidates = ['SoalGasing', 'Soal_Gasing', 'soal_gasing', 'Soal GASING'];
  for (var i = 0; i < candidates.length; i++) {
    var found = ss.getSheetByName(candidates[i]);
    if (found && found.getLastRow() > 1) {
      return candidates[i];
    }
  }
  for (var j = 0; j < candidates.length; j++) {
    if (ss.getSheetByName(candidates[j])) {
      return candidates[j];
    }
  }
  return 'SoalGasing';
}

function readSheetObjects(ss, sheetName) {
  var sheet = getOrCreateSheet(ss, sheetName);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];

  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) {
    return String(h || '').trim();
  });

  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    var isEmpty = row.every(function (cell) {
      return cell === '' || cell === null || cell === undefined;
    });
    if (isEmpty) continue;

    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var val = row[c];
      if (val instanceof Date) {
        obj[key] = Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");
      } else {
        obj[key] = val === null || val === undefined ? '' : val;
      }
    }
    rows.push(obj);
  }
  return rows;
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var mode = e && e.parameter && e.parameter.mode ? String(e.parameter.mode).toLowerCase() : '';
    var rawBankSoal = readSheetObjects(ss, 'BankSoal');
    var bankSoalOut =
      mode === 'siswa'
        ? rawBankSoal.map(function (item) {
            var copy = {};
            for (var key in item) {
              if (key !== 'kunci' && key !== 'pembahasan') {
                copy[key] = item[key];
              }
            }
            return copy;
          })
        : rawBankSoal;

    var soalGasingOut = readSheetObjects(ss, resolveSoalGasingSheetName(ss));

    var data = {
      Data_Siswa: readSheetObjects(ss, 'Data_Siswa'),
      Materi: readSheetObjects(ss, 'Materi'),
      BankSoal: bankSoalOut,
      HasilUjian: readSheetObjects(ss, 'HasilUjian'),
      KisiKisi: readSheetObjects(ss, 'KisiKisi'),
      Pengaturan: readSheetObjects(ss, 'Pengaturan'),
      SoalGasing: soalGasingOut,
      soal_gasing: soalGasingOut,
      HasilGasing: readSheetObjects(ss, 'HasilGasing'),
      Administrasi_Guru: readSheetObjects(ss, 'Administrasi_Guru'),
    };
    return jsonResponse({ status: 'ok', data: data });
  } catch (err) {
    return jsonResponse({ status: 'error', message: String(err) });
  }
}

function getOrCreateGasingFolder() {
  var folders = DriveApp.getFoldersByName(GASING_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  var folder = DriveApp.createFolder(GASING_FOLDER_NAME);
  return folder;
}

function getOrCreateRootDriveFolder() {
  var folders = DriveApp.getFoldersByName(ROOT_DRIVE_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(ROOT_DRIVE_FOLDER_NAME);
}

function sanitizeAdminFolderSegment(name, fallback) {
  var raw = String(name || '').trim();
  if (!raw) raw = String(fallback || '').trim();
  if (!raw) return '';
  return raw
    .replace(/\s*\/\s*/g, ' - ')
    .replace(/[\\:*?"<>|]+/g, '-')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getOrCreateChildFolder(parentFolder, childName) {
  var cleanName = sanitizeAdminFolderSegment(childName, '');
  if (!cleanName) return parentFolder;
  var folders = parentFolder.getFoldersByName(cleanName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return parentFolder.createFolder(cleanName);
}

function getOrCreateAdminDriveFolder(tahunPelajaran, semester, kategori) {
  var adminFolder = null;
  try {
    if (ADMIN_MAIN_FOLDER_ID) {
      adminFolder = DriveApp.getFolderById(ADMIN_MAIN_FOLDER_ID);
    }
  } catch (eFolderById) {
    adminFolder = null;
  }

  if (!adminFolder) {
    var rootFolder = getOrCreateRootDriveFolder();
    var subFolders = rootFolder.getFoldersByName(ADMIN_SUBFOLDER_NAME);
    adminFolder = subFolders.hasNext()
      ? subFolders.next()
      : rootFolder.createFolder(ADMIN_SUBFOLDER_NAME);
  }

  var targetFolder = adminFolder;
  var cleanTahun = sanitizeAdminFolderSegment(tahunPelajaran, '2026 - 2027');
  if (cleanTahun) {
    targetFolder = getOrCreateChildFolder(targetFolder, cleanTahun);
  }
  var cleanSemester = sanitizeAdminFolderSegment(semester, 'Semester 1');
  if (cleanSemester) {
    targetFolder = getOrCreateChildFolder(targetFolder, cleanSemester);
  }
  var cleanKategori = sanitizeAdminFolderSegment(kategori, 'Lainnya');
  if (cleanKategori) {
    targetFolder = getOrCreateChildFolder(targetFolder, cleanKategori);
  }
  return targetFolder;
}

function extractDriveFileIdFromUrl(rawUrl) {
  var url = String(rawUrl || '').trim();
  if (!url) return '';
  var matchFile = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (matchFile && matchFile[1]) return matchFile[1];
  var matchQuery = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchQuery && matchQuery[1]) return matchQuery[1];
  return '';
}

function trashDriveFileByUrl(rawUrl) {
  var fileId = extractDriveFileIdFromUrl(rawUrl);
  if (!fileId) return false;
  try {
    var file = DriveApp.getFileById(fileId);
    file.setTrashed(true);
    return true;
  } catch (eTrash) {
    return false;
  }
}

function upsertAdminDocRecord(ss, record) {
  var adminSheet = getOrCreateSheet(ss, 'Administrasi_Guru');
  ensureSheetColumn(adminSheet, 'ID');
  ensureSheetColumn(adminSheet, 'Tanggal');
  ensureSheetColumn(adminSheet, 'Judul_Dokumen');
  ensureSheetColumn(adminSheet, 'Tahun_Pelajaran');
  ensureSheetColumn(adminSheet, 'Semester');
  ensureSheetColumn(adminSheet, 'Kategori');
  ensureSheetColumn(adminSheet, 'URL_Drive');
  ensureSheetColumn(adminSheet, 'Catatan');

  var rowsAdmin = adminSheet.getDataRange().getValues();
  var hdrAdmin = rowsAdmin[0].map(function (h) {
    return String(h || '').trim();
  });

  var docId = String(record.id || 'ADM-' + Date.now()).trim();
  var docTanggal = String(record.tanggal || new Date().toISOString()).trim();
  var docJudul = String(record.judul_dokumen || record.judul || '').trim();
  var docTahun = String(record.tahun_pelajaran || '2026/2027').trim() || '2026/2027';
  var docSemester = String(record.semester || 'Semester 1').trim() || 'Semester 1';
  var docKategori = String(record.kategori || 'Lainnya').trim() || 'Lainnya';
  var docUrl = String(record.url_drive || '').trim();
  var docCatatan = String(record.catatan || '').trim();

  var valueMap = {
    ID: docId,
    Tanggal: docTanggal,
    Judul_Dokumen: docJudul,
    Tahun_Pelajaran: docTahun,
    Semester: docSemester,
    Kategori: docKategori,
    URL_Drive: docUrl,
    Catatan: docCatatan,
  };

  var idIdx = hdrAdmin.indexOf('ID');
  var foundAdmin = false;

  for (var ar = 1; ar < rowsAdmin.length; ar++) {
    if (idIdx >= 0 && String(rowsAdmin[ar][idIdx] || '').trim() === docId) {
      var rowNum = ar + 1;
      for (var colKey in valueMap) {
        var colIdx = hdrAdmin.indexOf(colKey);
        if (colIdx >= 0) {
          adminSheet.getRange(rowNum, colIdx + 1).setValue(valueMap[colKey]);
        }
      }
      foundAdmin = true;
      break;
    }
  }

  if (!foundAdmin) {
    var rowArray = hdrAdmin.map(function (colName) {
      return valueMap[colName] !== undefined ? valueMap[colName] : '';
    });
    adminSheet.appendRow(rowArray);
  }

  return {
    id: docId,
    tanggal: docTanggal,
    judul_dokumen: docJudul,
    tahun_pelajaran: docTahun,
    semester: docSemester,
    kategori: docKategori,
    url_drive: docUrl,
    URL_Drive: docUrl,
    url: docUrl,
    driveUrl: docUrl,
    catatan: docCatatan,
  };
}

function uploadAndSaveAdminDoc(ss, body) {
  var adminBase64 = String(body.file_base64 || '');
  if (adminBase64.indexOf(',') !== -1) {
    adminBase64 = adminBase64.split(',')[1];
  }
  if (!adminBase64) {
    return jsonResponse({ status: 'error', message: 'Data file tidak ditemukan.' });
  }

  var docTahun = String(body.tahun_pelajaran || body.Tahun_Pelajaran || '2026/2027').trim() || '2026/2027';
  var docSemester = String(body.semester || body.Semester || 'Semester 1').trim() || 'Semester 1';
  var docKategori = String(body.kategori || body.Kategori || 'Lainnya').trim() || 'Lainnya';

  var adminFolder = getOrCreateAdminDriveFolder(docTahun, docSemester, docKategori);
  var rawFileName = String(body.file_name || 'Dokumen_Administrasi').trim();
  var adminMime = String(body.mime_type || 'application/octet-stream');
  var adminBlob = Utilities.newBlob(
    Utilities.base64Decode(adminBase64),
    adminMime,
    rawFileName
  );
  var uploadedFile = adminFolder.createFile(adminBlob);
  try {
    uploadedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (eAdminShare) {}
  var driveUrl = 'https://drive.google.com/file/d/' + uploadedFile.getId() + '/view?usp=sharing';

  var savedRecord = upsertAdminDocRecord(ss, {
    id: body.id || 'ADM-' + Date.now(),
    tanggal: body.tanggal || new Date().toISOString(),
    judul_dokumen: body.judul_dokumen || body.judul || rawFileName,
    tahun_pelajaran: docTahun,
    semester: docSemester,
    kategori: docKategori,
    url_drive: driveUrl,
    catatan: body.catatan || '',
  });

  var folderPath =
    'Administrasi_Guru / ' +
    sanitizeAdminFolderSegment(docTahun, '2026 - 2027') +
    ' / ' +
    sanitizeAdminFolderSegment(docSemester, 'Semester 1') +
    ' / ' +
    sanitizeAdminFolderSegment(docKategori, 'Lainnya');

  savedRecord.folder_path = folderPath;

  return jsonResponse({
    status: 'ok',
    message: 'Dokumen berhasil diunggah ke ' + folderPath + ' & dicatat ke Administrasi_Guru.',
    id: savedRecord.id,
    tanggal: savedRecord.tanggal,
    judul_dokumen: savedRecord.judul_dokumen,
    tahun_pelajaran: savedRecord.tahun_pelajaran,
    semester: savedRecord.semester,
    kategori: savedRecord.kategori,
    folder_path: folderPath,
    url_drive: driveUrl,
    URL_Drive: driveUrl,
    url: driveUrl,
    driveUrl: driveUrl,
    catatan: savedRecord.catatan,
    data: savedRecord,
  });
}

function getOrCreateGasingCorrectedFolder() {
  var rootFolder = getOrCreateRootDriveFolder();
  var subFolders = rootFolder.getFoldersByName(GASING_CORRECTED_SUBFOLDER_NAME);
  if (subFolders.hasNext()) {
    return subFolders.next();
  }
  return rootFolder.createFolder(GASING_CORRECTED_SUBFOLDER_NAME);
}

function ensureSheetColumn(sheet, colName) {
  var lastCol = sheet.getLastColumn();
  if (lastCol <= 0) {
    sheet.getRange(1, 1).setValue(colName);
    sheet.getRange(1, 1).setFontWeight('bold');
    return 0;
  }
  var hdr = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var idx = hdr.indexOf(colName);
  if (idx !== -1) return idx;
  var newCol = lastCol + 1;
  sheet.getRange(1, newCol).setValue(colName);
  sheet.getRange(1, newCol).setFontWeight('bold');
  return newCol - 1;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = body.action || '';
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'submitHasilUjian') {
      var sheet = getOrCreateSheet(ss, 'HasilUjian');
      var headers = SHEET_SCHEMAS.HasilUjian;
      var row = body.row || body;
      var ts = row.timestamp || new Date().toISOString();
      var values = headers.map(function (h) {
        if (h === 'timestamp') return ts;
        return row[h] !== undefined && row[h] !== null ? row[h] : '';
      });
      sheet.appendRow(values);
      return jsonResponse({ status: 'ok', message: 'Hasil ujian berhasil disimpan.', timestamp: ts });
    }

    if (action === 'updateKoreksiUraian') {
      var sheetUjian = getOrCreateSheet(ss, 'HasilUjian');
      var dataRange = sheetUjian.getDataRange().getValues();
      var hdr = dataRange[0].map(function (h) {
        return String(h).trim();
      });
      var tsIdx = hdr.indexOf('timestamp');
      var namaIdx = hdr.indexOf('nama_siswa');
      var paketIdx = hdr.indexOf('paket');
      var skorIdx = hdr.indexOf('skor');
      var statusIdx = hdr.indexOf('status');
      var detailIdx = hdr.indexOf('detail_jawaban');
      var skorUraianIdx = hdr.indexOf('skor_uraian');
      var catatanIdx = hdr.indexOf('catatan_guru');

      var targetTs = String(body.timestamp || '').trim();
      var targetNama = String(body.nama_siswa || '').trim();
      var targetPaket = String(body.paket || '').trim();
      var updated = false;

      for (var r = 1; r < dataRange.length; r++) {
        var rowTs = dataRange[r][tsIdx];
        var rowTsStr =
          rowTs instanceof Date
            ? Utilities.formatDate(rowTs, Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss")
            : String(rowTs || '').trim();
        var rowNama = String(dataRange[r][namaIdx] || '').trim();
        var rowPaket = String(dataRange[r][paketIdx] || '').trim();

        if (
          (targetTs && rowTsStr === targetTs && rowNama === targetNama) ||
          (!targetTs && rowNama === targetNama && rowPaket === targetPaket)
        ) {
          var rowNum = r + 1;
          if (skorIdx >= 0 && body.skor !== undefined) sheetUjian.getRange(rowNum, skorIdx + 1).setValue(body.skor);
          if (statusIdx >= 0 && body.status !== undefined) sheetUjian.getRange(rowNum, statusIdx + 1).setValue(body.status);
          if (detailIdx >= 0 && body.detail_jawaban !== undefined)
            sheetUjian.getRange(rowNum, detailIdx + 1).setValue(body.detail_jawaban);
          if (skorUraianIdx >= 0 && body.skor_uraian !== undefined)
            sheetUjian.getRange(rowNum, skorUraianIdx + 1).setValue(body.skor_uraian);
          if (catatanIdx >= 0 && body.catatan_guru !== undefined)
            sheetUjian.getRange(rowNum, catatanIdx + 1).setValue(body.catatan_guru);
          updated = true;
          break;
        }
      }

      if (!updated) {
        return jsonResponse({ status: 'error', message: 'Data hasil ujian tidak ditemukan.' });
      }
      return jsonResponse({ status: 'ok', message: 'Koreksi uraian berhasil diperbarui.' });
    }

    if (action === 'deleteHasilUjian') {
      var sheetDel = getOrCreateSheet(ss, 'HasilUjian');
      var rowsDel = sheetDel.getDataRange().getValues();
      var hdrDel = rowsDel[0].map(function (h) {
        return String(h).trim();
      });
      var dTsIdx = hdrDel.indexOf('timestamp');
      var dNamaIdx = hdrDel.indexOf('nama_siswa');
      var dAbsenIdx = hdrDel.indexOf('no_absen');
      var dMapelIdx = hdrDel.indexOf('mapel');
      var dPaketIdx = hdrDel.indexOf('paket');

      var targetsList = Array.isArray(body.rows) && body.rows.length > 0 ? body.rows : [body];
      var deletedCount = 0;

      for (var rowIdx = rowsDel.length - 1; rowIdx >= 1; rowIdx--) {
        var curTs = rowsDel[rowIdx][dTsIdx];
        var curTsStr =
          curTs instanceof Date
            ? Utilities.formatDate(curTs, Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss")
            : String(curTs || '').trim();
        var curNama = String(rowsDel[rowIdx][dNamaIdx] || '').trim();
        var curAbsen = String(rowsDel[rowIdx][dAbsenIdx] || '').trim();
        var curMapel = String(rowsDel[rowIdx][dMapelIdx] || '').trim();
        var curPaket = String(rowsDel[rowIdx][dPaketIdx] || '').trim();

        var matched = targetsList.some(function (t) {
          var tTs = String((t && t.timestamp) || '').trim();
          var tNama = String((t && t.nama_siswa) || '').trim();
          var tAbsen = String((t && t.no_absen) || '').trim();
          var tMapel = String((t && t.mapel) || '').trim();
          var tPaket = String((t && t.paket) || '').trim();
          if (tTs && curTsStr === tTs && curNama === tNama) return true;
          return (
            !tTs &&
            curNama === tNama &&
            curAbsen === tAbsen &&
            curMapel === tMapel &&
            curPaket === tPaket
          );
        });

        if (matched) {
          sheetDel.deleteRow(rowIdx + 1);
          deletedCount++;
        }
      }

      return jsonResponse({
        status: 'ok',
        deletedCount: deletedCount,
        message: deletedCount + ' data hasil ujian dihapus.',
      });
    }

    if (action === 'submitHasilGasing') {
      var folder = getOrCreateGasingFolder();
      var base64Data = String(body.foto_base64 || '');
      if (base64Data.indexOf(',') !== -1) {
        base64Data = base64Data.split(',')[1];
      }
      var mimeType = body.mime_type || 'image/jpeg';
      var safeNama = String(body.nama_siswa || 'Siswa').replace(/[^a-zA-Z0-9_-]/g, '_');
      var fileName =
        'GASING_' +
        safeNama +
        '_Absen' +
        (body.no_absen || '0') +
        '_' +
        (body.id_soal || 'Latihan') +
        '_' +
        Date.now() +
        '.jpg';

      var linkFoto = '';
      if (base64Data) {
        var decoded = Utilities.base64Decode(base64Data);
        var blob = Utilities.newBlob(decoded, mimeType, fileName);
        var file = folder.createFile(blob);
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        linkFoto = 'https://drive.google.com/file/d/' + file.getId() + '/view?usp=sharing';
      }

      var sheetGasing = getOrCreateSheet(ss, 'HasilGasing');
      var tsGasing = body.timestamp || new Date().toISOString();
      var gasingRow = [
        tsGasing,
        body.nama_siswa || '',
        body.no_absen || '',
        body.tanggal_lahir || '',
        body.id_soal || '',
        linkFoto,
        '',
        '',
        'Menunggu Koreksi',
      ];
      sheetGasing.appendRow(gasingRow);

      return jsonResponse({
        status: 'ok',
        message: 'Pekerjaan GASING berhasil dikirim.',
        link_foto_kerja: linkFoto,
        timestamp: tsGasing,
      });
    }

    if (
      action === 'updateKoreksiGasing' ||
      action === 'update_koreksi_gasing' ||
      action === 'grade_gasing'
    ) {
      var sheetHG = getOrCreateSheet(ss, 'HasilGasing');
      var koreksiLinkCol = ensureSheetColumn(sheetHG, 'link_foto_koreksi');
      var tglDiperiksaCol = ensureSheetColumn(sheetHG, 'tgl_diperiksa');

      var rowsHG = sheetHG.getDataRange().getValues();
      var hdrHG = rowsHG[0].map(function (h) {
        return String(h).trim();
      });
      var tsCol = hdrHG.indexOf('timestamp');
      var namaCol = hdrHG.indexOf('nama_siswa');
      var soalCol = hdrHG.indexOf('id_soal');
      var skorCol = hdrHG.indexOf('skor');
      var catatanCol = hdrHG.indexOf('catatan_guru');
      var statusCol = hdrHG.indexOf('status');

      var linkFotoKoreksi = '';
      var rawAnnotated = String(
        body.annotated_foto_base64 ||
          body.foto_koreksi_base64 ||
          body.annotated_image_base64 ||
          body.foto_base64 ||
          ''
      );
      if (rawAnnotated.indexOf(',') !== -1) {
        rawAnnotated = rawAnnotated.split(',')[1];
      }
      if (rawAnnotated) {
        var folderKoreksi = getOrCreateGasingCorrectedFolder();
        var safeNamaK = String(body.nama_siswa || 'Siswa').replace(/[^a-zA-Z0-9_-]/g, '_');
        var mimeK = String(body.annotated_mime_type || body.mime_type || 'image/jpeg');
        var extK = mimeK.indexOf('png') !== -1 ? '.png' : '.jpg';
        var koreksiName =
          'KOREKSI_GASING_' +
          safeNamaK +
          '_Absen' +
          (body.no_absen || '0') +
          '_' +
          (body.id_soal || 'Latihan') +
          '_' +
          Date.now() +
          extK;
        var koreksiBlob = Utilities.newBlob(
          Utilities.base64Decode(rawAnnotated),
          mimeK,
          koreksiName
        );
        var koreksiFile = folderKoreksi.createFile(koreksiBlob);
        try {
          koreksiFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        } catch (eShare) {}
        linkFotoKoreksi =
          'https://drive.google.com/file/d/' + koreksiFile.getId() + '/view?usp=sharing';
      }

      var tTs = String(body.timestamp || '').trim();
      var tNama = String(body.nama_siswa || '').trim();
      var tSoal = String(body.id_soal || '').trim();
      var tglDiperiksaVal = String(body.tgl_diperiksa || new Date().toISOString()).trim();
      var found = false;

      for (var i = 1; i < rowsHG.length; i++) {
        var rTs = rowsHG[i][tsCol];
        var rTsStr =
          rTs instanceof Date
            ? Utilities.formatDate(rTs, Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss")
            : String(rTs || '').trim();
        var rNama = String(rowsHG[i][namaCol] || '').trim();
        var rSoal = String(rowsHG[i][soalCol] || '').trim();
        var tsMatched =
          rTsStr === tTs ||
          (rTsStr.length >= 19 &&
            tTs.length >= 19 &&
            rTsStr.slice(0, 19) === tTs.slice(0, 19));

        if (tsMatched && rNama === tNama && (!tSoal || rSoal === tSoal)) {
          var targetRow = i + 1;
          if (skorCol >= 0) sheetHG.getRange(targetRow, skorCol + 1).setValue(body.skor);
          if (catatanCol >= 0)
            sheetHG.getRange(targetRow, catatanCol + 1).setValue(body.catatan_guru || '');
          if (statusCol >= 0)
            sheetHG.getRange(targetRow, statusCol + 1).setValue(body.status || 'Sudah Dikoreksi');
          if (koreksiLinkCol >= 0 && linkFotoKoreksi) {
            sheetHG.getRange(targetRow, koreksiLinkCol + 1).setValue(linkFotoKoreksi);
          }
          if (tglDiperiksaCol >= 0) {
            sheetHG.getRange(targetRow, tglDiperiksaCol + 1).setValue(tglDiperiksaVal);
          }
          found = true;
          break;
        }
      }

      if (!found) {
        return jsonResponse({ status: 'error', message: 'Data kiriman GASING tidak ditemukan.' });
      }
      return jsonResponse({
        status: 'ok',
        message: 'Penilaian & hasil koreksi GASING berhasil disimpan.',
        link_foto_koreksi: linkFotoKoreksi,
        tgl_diperiksa: tglDiperiksaVal,
        data: {
          link_foto_koreksi: linkFotoKoreksi,
          tgl_diperiksa: tglDiperiksaVal,
        },
      });
    }

    if (action === 'saveSettings') {
      var settingsRows = Array.isArray(body.rows) ? body.rows : [];
      var sheetSet = getOrCreateSheet(ss, 'Pengaturan');
      sheetSet.clearContents();
      sheetSet.getRange(1, 1, 1, 2).setValues([SHEET_SCHEMAS.Pengaturan]);
      sheetSet.getRange(1, 1, 1, 2).setFontWeight('bold');
      if (settingsRows.length > 0) {
        var matrix = settingsRows.map(function (item) {
          return [item.kunci_pengaturan || '', item.nilai !== undefined ? String(item.nilai) : ''];
        });
        sheetSet.getRange(2, 1, matrix.length, 2).setValues(matrix);
      }
      return jsonResponse({ status: 'ok', message: 'Pengaturan berhasil disimpan.' });
    }

    if (action === 'uploadAdminDoc') {
      return uploadAndSaveAdminDoc(ss, body);
    }

    if (action === 'saveAdminDoc') {
      var savedAdminDoc = upsertAdminDocRecord(ss, {
        id: body.id || 'ADM-' + Date.now(),
        tanggal: body.tanggal || new Date().toISOString(),
        judul_dokumen: body.judul_dokumen || body.judul || '',
        tahun_pelajaran: body.tahun_pelajaran || body.Tahun_Pelajaran || '2026/2027',
        semester: body.semester || body.Semester || 'Semester 1',
        kategori: body.kategori || body.Kategori || 'Lainnya',
        url_drive: body.url_drive || '',
        catatan: body.catatan || '',
      });

      return jsonResponse({
        status: 'ok',
        message: 'Dokumen Administrasi_Guru berhasil disimpan.',
        id: savedAdminDoc.id,
        data: savedAdminDoc,
      });
    }

    if (action === 'deleteAdminDoc') {
      var sheetAdminDel = getOrCreateSheet(ss, 'Administrasi_Guru');
      var rowsAdminDel = sheetAdminDel.getDataRange().getValues();
      var hdrAdminDel = rowsAdminDel[0].map(function (h) {
        return String(h || '').trim();
      });
      var delIdIdx = hdrAdminDel.indexOf('ID');
      var delUrlIdx = hdrAdminDel.indexOf('URL_Drive');
      var targetDelId = String(body.id || '').trim();
      var candidateUrls = [];
      if (body.url_drive) {
        candidateUrls.push(String(body.url_drive).trim());
      }
      var removedAdmin = 0;

      for (var dr = rowsAdminDel.length - 1; dr >= 1; dr--) {
        if (delIdIdx >= 0 && String(rowsAdminDel[dr][delIdIdx] || '').trim() === targetDelId) {
          if (delUrlIdx >= 0) {
            var rowDriveUrl = String(rowsAdminDel[dr][delUrlIdx] || '').trim();
            if (rowDriveUrl && candidateUrls.indexOf(rowDriveUrl) === -1) {
              candidateUrls.push(rowDriveUrl);
            }
          }
          sheetAdminDel.deleteRow(dr + 1);
          removedAdmin++;
        }
      }

      var trashedCount = 0;
      for (var cu = 0; cu < candidateUrls.length; cu++) {
        if (trashDriveFileByUrl(candidateUrls[cu])) {
          trashedCount++;
        }
      }

      return jsonResponse({
        status: 'ok',
        deletedCount: removedAdmin,
        trashedDriveCount: trashedCount,
        message:
          trashedCount > 0
            ? 'Dokumen Administrasi_Guru dihapus dan file Drive dipindahkan ke Sampah.'
            : 'Dokumen Administrasi_Guru berhasil dihapus.',
      });
    }

    if (
      action === 'saveSoalGasing' ||
      action === 'addSoalGasing' ||
      action === 'updateSoalGasing' ||
      action === 'upsertSoalGasing'
    ) {
      var sgSheetName = resolveSoalGasingSheetName(ss);
      var sheetSG = getOrCreateSheet(ss, sgSheetName);
      var sgLastCol = sheetSG.getLastColumn();
      var sgHdrRaw =
        sgLastCol > 0
          ? sheetSG.getRange(1, 1, 1, sgLastCol).getValues()[0]
          : SHEET_SCHEMAS.SoalGasing;
      var sgHdrLower = sgHdrRaw.map(function (h) {
        return String(h || '').trim().toLowerCase();
      });

      var findSgCol = function (aliases) {
        for (var a = 0; a < aliases.length; a++) {
          var idx = sgHdrLower.indexOf(aliases[a].toLowerCase());
          if (idx !== -1) return idx;
        }
        return -1;
      };

      var sgIdCol = findSgCol(['id_soal', 'id', 'kode_soal']);
      var sgJudulCol = findSgCol(['judul_latihan', 'judul_soal', 'judul', 'title']);
      var sgPertanyaanCol = findSgCol(['pertanyaan', 'soal', 'isi_soal', 'instruksi']);
      var sgGambarCol = findSgCol(['gambar_soal', 'gambar', 'url_gambar']);
      var sgBobotCol = findSgCol(['bobot', 'skor_maks', 'poin']);
      var sgStatusCol = findSgCol(['status_aktif', 'status']);

      if (sgIdCol === -1) sgIdCol = ensureSheetColumn(sheetSG, 'id_soal');
      if (sgJudulCol === -1) sgJudulCol = ensureSheetColumn(sheetSG, 'judul_latihan');
      if (sgPertanyaanCol === -1) sgPertanyaanCol = ensureSheetColumn(sheetSG, 'pertanyaan');
      if (sgGambarCol === -1) sgGambarCol = ensureSheetColumn(sheetSG, 'gambar_soal');
      if (sgBobotCol === -1) sgBobotCol = ensureSheetColumn(sheetSG, 'bobot');
      if (sgStatusCol === -1) sgStatusCol = ensureSheetColumn(sheetSG, 'status_aktif');

      var sgObj = body.soal_obj && typeof body.soal_obj === 'object' ? body.soal_obj : body;
      var sgIdVal = String(sgObj.id_soal || sgObj.id || body.id_soal || body.id || '').trim();
      var sgOrigIdVal = String(
        body.original_id_soal || body.original_id || sgObj.original_id_soal || sgObj.original_id || ''
      ).trim();
      var sgJudulVal = String(
        sgObj.judul_latihan ||
          sgObj.judul_soal ||
          sgObj.judul ||
          body.judul_latihan ||
          body.judul_soal ||
          body.judul ||
          ''
      ).trim();
      var sgPertanyaanVal = String(
        sgObj.pertanyaan || sgObj.soal || body.pertanyaan || body.soal || ''
      ).trim();
      var sgGambarVal = String(
        sgObj.gambar_soal || sgObj.gambar || body.gambar_soal || body.gambar || ''
      ).trim();
      var rawBobot = sgObj.bobot !== undefined ? sgObj.bobot : body.bobot;
      var sgBobotVal = rawBobot !== undefined && rawBobot !== '' ? Number(rawBobot) : 100;
      if (isNaN(sgBobotVal)) sgBobotVal = 100;
      var sgStatusVal = String(
        sgObj.status_aktif || sgObj.status || body.status_aktif || body.status || 'AKTIF'
      )
        .trim()
        .toUpperCase();

      if (!sgIdVal) {
        sgIdVal = 'GASING-' + Date.now();
      }

      var sgRows = sheetSG.getDataRange().getValues();
      var sgTargetRow = -1;
      var sgIdLower = sgIdVal.toLowerCase();
      var sgOrigIdLower = sgOrigIdVal ? sgOrigIdVal.toLowerCase() : '';

      if (sgOrigIdLower) {
        for (var sro = 1; sro < sgRows.length; sro++) {
          var existingOrigId = String(sgRows[sro][sgIdCol] || '').trim().toLowerCase();
          if (existingOrigId && existingOrigId === sgOrigIdLower) {
            sgTargetRow = sro + 1;
            break;
          }
        }
      }

      if (sgTargetRow === -1) {
        for (var sr = 1; sr < sgRows.length; sr++) {
          var existingId = String(sgRows[sr][sgIdCol] || '').trim().toLowerCase();
          if (existingId && existingId === sgIdLower) {
            sgTargetRow = sr + 1;
            break;
          }
        }
      }

      var maxCols = Math.max(
        sheetSG.getLastColumn(),
        sgIdCol + 1,
        sgJudulCol + 1,
        sgPertanyaanCol + 1,
        sgGambarCol + 1,
        sgBobotCol + 1,
        sgStatusCol + 1
      );

      if (sgTargetRow > 0) {
        sheetSG.getRange(sgTargetRow, sgIdCol + 1).setValue(sgIdVal);
        sheetSG.getRange(sgTargetRow, sgJudulCol + 1).setValue(sgJudulVal);
        sheetSG.getRange(sgTargetRow, sgPertanyaanCol + 1).setValue(sgPertanyaanVal);
        sheetSG.getRange(sgTargetRow, sgGambarCol + 1).setValue(sgGambarVal);
        sheetSG.getRange(sgTargetRow, sgBobotCol + 1).setValue(sgBobotVal);
        sheetSG.getRange(sgTargetRow, sgStatusCol + 1).setValue(sgStatusVal);
      } else {
        var newSgRow = [];
        for (var ci = 0; ci < maxCols; ci++) {
          newSgRow.push('');
        }
        newSgRow[sgIdCol] = sgIdVal;
        newSgRow[sgJudulCol] = sgJudulVal;
        newSgRow[sgPertanyaanCol] = sgPertanyaanVal;
        newSgRow[sgGambarCol] = sgGambarVal;
        newSgRow[sgBobotCol] = sgBobotVal;
        newSgRow[sgStatusCol] = sgStatusVal;
        sheetSG.appendRow(newSgRow);
      }

      SpreadsheetApp.flush();

      return jsonResponse({
        status: 'ok',
        message: 'Soal GASING berhasil disimpan.',
        data: {
          id_soal: sgIdVal,
          judul_latihan: sgJudulVal,
          pertanyaan: sgPertanyaanVal,
          gambar_soal: sgGambarVal,
          bobot: sgBobotVal,
          status_aktif: sgStatusVal,
        },
      });
    }

    if (action === 'deleteSoalGasing') {
      var sheetSGDel = getOrCreateSheet(ss, resolveSoalGasingSheetName(ss));
      var rowsSGDel = sheetSGDel.getDataRange().getValues();
      var hdrSGDel = rowsSGDel[0].map(function (h) {
        return String(h || '').trim().toLowerCase();
      });
      var delSgIdIdx = hdrSGDel.indexOf('id_soal');
      if (delSgIdIdx === -1) delSgIdIdx = hdrSGDel.indexOf('id');
      if (delSgIdIdx === -1) delSgIdIdx = hdrSGDel.indexOf('kode_soal');
      var targetSgId = String(body.id_soal || body.id || '').trim().toLowerCase();
      var removedSg = 0;

      if (delSgIdIdx >= 0 && targetSgId) {
        for (var sgr = rowsSGDel.length - 1; sgr >= 1; sgr--) {
          if (String(rowsSGDel[sgr][delSgIdIdx] || '').trim().toLowerCase() === targetSgId) {
            sheetSGDel.deleteRow(sgr + 1);
            removedSg++;
          }
        }
      }

      SpreadsheetApp.flush();

      return jsonResponse({
        status: 'ok',
        deletedCount: removedSg,
        message: 'Soal GASING berhasil dihapus.',
      });
    }

    if (action === 'replaceSheet') {
      var sheetName = String(body.sheetName || '');
      var allowed = [
        'Data_Siswa',
        'Materi',
        'BankSoal',
        'KisiKisi',
        'SoalGasing',
        'HasilUjian',
        'HasilGasing',
        'Administrasi_Guru',
      ];
      if (allowed.indexOf(sheetName) === -1) {
        return jsonResponse({ status: 'error', message: 'Nama sheet tidak valid: ' + sheetName });
      }
      var headers = SHEET_SCHEMAS[sheetName];
      var resolvedSheetName = sheetName === 'SoalGasing' ? resolveSoalGasingSheetName(ss) : sheetName;
      var targetSheet = getOrCreateSheet(ss, resolvedSheetName);
      targetSheet.clearContents();
      targetSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      targetSheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');

      var newRows = Array.isArray(body.rows) ? body.rows : [];
      if (newRows.length > 0) {
        var rowMatrix = newRows.map(function (obj) {
          return headers.map(function (h) {
            if (obj[h] !== undefined && obj[h] !== null) return obj[h];
            if (sheetName === 'SoalGasing') {
              if (h === 'id_soal') return obj.id !== undefined ? obj.id : '';
              if (h === 'judul_latihan') return obj.judul_soal || obj.judul || '';
              if (h === 'pertanyaan') return obj.soal || '';
              if (h === 'gambar_soal') return obj.gambar || '';
              if (h === 'status_aktif') return obj.status || 'AKTIF';
            }
            return '';
          });
        });
        targetSheet.getRange(2, 1, rowMatrix.length, headers.length).setValues(rowMatrix);
      }
      SpreadsheetApp.flush();
      return jsonResponse({ status: 'ok', message: 'Sheet ' + sheetName + ' berhasil diperbarui.' });
    }

    if (action === 'deleteAllData') {
      var targets = Array.isArray(body.sheets)
        ? body.sheets
        : ['HasilUjian', 'HasilGasing'];
      for (var k = 0; k < targets.length; k++) {
        var name = targets[k];
        if (!SHEET_SCHEMAS[name]) continue;
        var sh = getOrCreateSheet(ss, name);
        var hdrs = SHEET_SCHEMAS[name];
        sh.clearContents();
        sh.getRange(1, 1, 1, hdrs.length).setValues([hdrs]);
        sh.getRange(1, 1, 1, hdrs.length).setFontWeight('bold');
      }
      return jsonResponse({ status: 'ok', message: 'Dataset terpilih berhasil dikosongkan.' });
    }

    return jsonResponse({ status: 'error', message: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse({ status: 'error', message: String(err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (eRelease) {}
  }
}
