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
  Administrasi_Guru: ['ID', 'Tanggal', 'Judul_Dokumen', 'Kategori', 'URL_Drive', 'Catatan'],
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

    var data = {
      Data_Siswa: readSheetObjects(ss, 'Data_Siswa'),
      Materi: readSheetObjects(ss, 'Materi'),
      BankSoal: bankSoalOut,
      HasilUjian: readSheetObjects(ss, 'HasilUjian'),
      KisiKisi: readSheetObjects(ss, 'KisiKisi'),
      Pengaturan: readSheetObjects(ss, 'Pengaturan'),
      SoalGasing: readSheetObjects(ss, 'SoalGasing'),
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

function getOrCreateAdminDriveFolder(kategori) {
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

  var rawCat = String(kategori || '').trim();
  if (!rawCat) {
    return adminFolder;
  }
  var cleanCat = rawCat.replace(/\s*\/\s*/g, ' - ');
  var catFolders = adminFolder.getFoldersByName(cleanCat);
  if (catFolders.hasNext()) {
    return catFolders.next();
  }
  return adminFolder.createFolder(cleanCat);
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
      var adminBase64 = String(body.file_base64 || '');
      if (adminBase64.indexOf(',') !== -1) {
        adminBase64 = adminBase64.split(',')[1];
      }
      if (!adminBase64) {
        return jsonResponse({ status: 'error', message: 'Data file tidak ditemukan.' });
      }

      var docKategori = String(body.kategori || 'Lainnya').trim();
      var adminFolder = getOrCreateAdminDriveFolder(docKategori);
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
      var driveUrl =
        'https://drive.google.com/file/d/' + uploadedFile.getId() + '/view?usp=sharing';

      var adminSheet = getOrCreateSheet(ss, 'Administrasi_Guru');
      var docId = String(body.id || 'ADM-' + Date.now()).trim();
      var docTanggal = String(body.tanggal || new Date().toISOString());
      var docJudul = String(body.judul_dokumen || body.judul || rawFileName).trim();
      var docCatatan = String(body.catatan || '').trim();

      var existingAdminRows = adminSheet.getDataRange().getValues();
      var existingHdr = existingAdminRows[0].map(function (h) {
        return String(h).trim();
      });
      var exIdIdx = existingHdr.indexOf('ID');
      var updatedExisting = false;
      for (var er = 1; er < existingAdminRows.length; er++) {
        if (exIdIdx >= 0 && String(existingAdminRows[er][exIdIdx] || '').trim() === docId) {
          var exRowNum = er + 1;
          var exTgl = existingHdr.indexOf('Tanggal');
          var exJdl = existingHdr.indexOf('Judul_Dokumen');
          var exKat = existingHdr.indexOf('Kategori');
          var exUrl = existingHdr.indexOf('URL_Drive');
          var exCat = existingHdr.indexOf('Catatan');
          if (exTgl >= 0) adminSheet.getRange(exRowNum, exTgl + 1).setValue(docTanggal);
          if (exJdl >= 0) adminSheet.getRange(exRowNum, exJdl + 1).setValue(docJudul);
          if (exKat >= 0) adminSheet.getRange(exRowNum, exKat + 1).setValue(docKategori);
          if (exUrl >= 0) adminSheet.getRange(exRowNum, exUrl + 1).setValue(driveUrl);
          if (exCat >= 0) adminSheet.getRange(exRowNum, exCat + 1).setValue(docCatatan);
          updatedExisting = true;
          break;
        }
      }
      if (!updatedExisting) {
        adminSheet.appendRow([docId, docTanggal, docJudul, docKategori, driveUrl, docCatatan]);
      }

      var adminDocPayload = {
        id: docId,
        tanggal: docTanggal,
        judul_dokumen: docJudul,
        kategori: docKategori,
        url_drive: driveUrl,
        URL_Drive: driveUrl,
        url: driveUrl,
        driveUrl: driveUrl,
        catatan: docCatatan,
      };

      return jsonResponse({
        status: 'ok',
        message: 'Dokumen berhasil diunggah ke Drive & dicatat ke Administrasi_Guru.',
        id: docId,
        tanggal: docTanggal,
        judul_dokumen: docJudul,
        kategori: docKategori,
        url_drive: driveUrl,
        URL_Drive: driveUrl,
        url: driveUrl,
        driveUrl: driveUrl,
        catatan: docCatatan,
        data: adminDocPayload,
      });
    }

    if (action === 'saveAdminDoc') {
      var sheetAdminSave = getOrCreateSheet(ss, 'Administrasi_Guru');
      var rowsAdmin = sheetAdminSave.getDataRange().getValues();
      var hdrAdmin = rowsAdmin[0].map(function (h) {
        return String(h).trim();
      });
      var idIdx = hdrAdmin.indexOf('ID');
      var tglIdx = hdrAdmin.indexOf('Tanggal');
      var jdlIdx = hdrAdmin.indexOf('Judul_Dokumen');
      var katIdx = hdrAdmin.indexOf('Kategori');
      var urlIdx = hdrAdmin.indexOf('URL_Drive');
      var catIdx = hdrAdmin.indexOf('Catatan');

      var saveId = String(body.id || 'ADM-' + Date.now()).trim();
      var saveTgl = String(body.tanggal || new Date().toISOString());
      var saveJdl = String(body.judul_dokumen || body.judul || '').trim();
      var saveKat = String(body.kategori || 'Lainnya').trim();
      var saveUrl = String(body.url_drive || '').trim();
      var saveCat = String(body.catatan || '').trim();
      var foundAdmin = false;

      for (var ar = 1; ar < rowsAdmin.length; ar++) {
        if (idIdx >= 0 && String(rowsAdmin[ar][idIdx] || '').trim() === saveId) {
          var rowA = ar + 1;
          if (tglIdx >= 0) sheetAdminSave.getRange(rowA, tglIdx + 1).setValue(saveTgl);
          if (jdlIdx >= 0) sheetAdminSave.getRange(rowA, jdlIdx + 1).setValue(saveJdl);
          if (katIdx >= 0) sheetAdminSave.getRange(rowA, katIdx + 1).setValue(saveKat);
          if (urlIdx >= 0) sheetAdminSave.getRange(rowA, urlIdx + 1).setValue(saveUrl);
          if (catIdx >= 0) sheetAdminSave.getRange(rowA, catIdx + 1).setValue(saveCat);
          foundAdmin = true;
          break;
        }
      }

      if (!foundAdmin) {
        sheetAdminSave.appendRow([saveId, saveTgl, saveJdl, saveKat, saveUrl, saveCat]);
      }

      return jsonResponse({
        status: 'ok',
        message: 'Dokumen Administrasi_Guru berhasil disimpan.',
        id: saveId,
      });
    }

    if (action === 'deleteAdminDoc') {
      var sheetAdminDel = getOrCreateSheet(ss, 'Administrasi_Guru');
      var rowsAdminDel = sheetAdminDel.getDataRange().getValues();
      var hdrAdminDel = rowsAdminDel[0].map(function (h) {
        return String(h).trim();
      });
      var delIdIdx = hdrAdminDel.indexOf('ID');
      var targetDelId = String(body.id || '').trim();
      var removedAdmin = 0;

      for (var dr = rowsAdminDel.length - 1; dr >= 1; dr--) {
        if (delIdIdx >= 0 && String(rowsAdminDel[dr][delIdIdx] || '').trim() === targetDelId) {
          sheetAdminDel.deleteRow(dr + 1);
          removedAdmin++;
        }
      }

      return jsonResponse({
        status: 'ok',
        deletedCount: removedAdmin,
        message: 'Dokumen Administrasi_Guru berhasil dihapus.',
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
      var targetSheet = getOrCreateSheet(ss, sheetName);
      targetSheet.clearContents();
      targetSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      targetSheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');

      var newRows = Array.isArray(body.rows) ? body.rows : [];
      if (newRows.length > 0) {
        var rowMatrix = newRows.map(function (obj) {
          return headers.map(function (h) {
            return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
          });
        });
        targetSheet.getRange(2, 1, rowMatrix.length, headers.length).setValues(rowMatrix);
      }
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
