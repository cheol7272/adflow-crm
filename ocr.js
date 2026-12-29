/* AdFlow Contract Image Extraction Engine
 * 1) Server-side Gemini Vision API (/api/ocr) when GEMINI_API_KEY is configured
 * 2) Optional client-side Tesseract.js OCR fallback (if online)
 * 3) Korean advertising contract text regex parser
 * 4) Realistic sample contract image generator for instant testing
 */
(function (global) {
  function parseKoreanContractText(text) {
    const clean = (text || '').replace(/\r/g, '\n');
    const numFrom = (str) => {
      if (!str) return 0;
      const digits = String(str).replace(/[^\d]/g, '');
      return digits ? parseInt(digits, 10) : 0;
    };
    const normDate = (y, m, d) => {
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      return `${y}-${mm}-${dd}`;
    };

    const bizMatch = clean.match(/(\d{3}-\d{2}-\d{5})/);
    const phoneMatch = clean.match(/(01[016789]-?\d{3,4}-?\d{4}|02-?\d{3,4}-?\d{4}|0[3-6][1-5]-?\d{3,4}-?\d{4})/);
    const emailMatch = clean.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    const contractNoMatch = clean.match(/(?:계약\s*번호|No\.?)\s*[:：]?\s*([A-Z0-9-]{4,20})/i);

    const companyMatch = clean.match(/(?:광고주|갑|상호명|회사명)\s*[:：(（]?\s*([가-힣A-Za-z0-9()주\s]{2,25})/);
    const titleMatch = clean.match(/(?:계약명|건명|캠페인명|용역명)\s*[:：]\s*([^\n]{3,50})/);
    const contactMatch = clean.match(/(?:담당자|대표자)\s*[:：]\s*([가-힣]{2,5}(?:\s*(?:대표|이사|팀장|실장|매니저|과장|부장|차장))?)/);

    const periodMatch = clean.match(/(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})일?\s*[~\-부터]+\s*(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/);
    let startDate = '', endDate = '';
    if (periodMatch) {
      startDate = normDate(periodMatch[1], periodMatch[2], periodMatch[3]);
      endDate = normDate(periodMatch[4], periodMatch[5], periodMatch[6]);
    }

    const signedMatch = clean.match(/(?:계약일|체결일|작성일)\s*[:：]?\s*(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/);
    const signedDate = signedMatch ? normDate(signedMatch[1], signedMatch[2], signedMatch[3]) : '';

    const totalMatch = clean.match(/(?:총\s*계약\s*금액|합계\s*금액|총액|계약\s*금액)\s*[:：]?\s*(?:금\s*)?([\d,]+)\s*원/);
    const supplyMatch = clean.match(/(?:공급\s*가액)\s*[:：]?\s*(?:금\s*)?([\d,]+)\s*원/);
    const vatMatch = clean.match(/(?:부가\s*가치세|부가세|VAT)\s*[:：]?\s*(?:금\s*)?([\d,]+)\s*원/i);

    let totalAmount = totalMatch ? numFrom(totalMatch[1]) : 0;
    let supplyAmount = supplyMatch ? numFrom(supplyMatch[1]) : 0;
    let vatAmount = vatMatch ? numFrom(vatMatch[1]) : 0;

    if (supplyAmount > 0 && vatAmount === 0 && totalAmount === 0) {
      vatAmount = Math.round(supplyAmount * 0.1);
      totalAmount = supplyAmount + vatAmount;
    } else if (totalAmount > 0 && supplyAmount === 0) {
      supplyAmount = Math.round(totalAmount / 1.1);
      vatAmount = totalAmount - supplyAmount;
    }

    const channels = [];
    const kwList = [
      ['네이버 검색', '네이버 검색광고'],
      ['쇼핑검색', '네이버 쇼핑검색'],
      ['플레이스', '네이버 플레이스'],
      ['메타', '메타 광고'],
      ['인스타', '인스타그램'],
      ['페이스북', '메타 광고'],
      ['유튜브', '유튜브'],
      ['구글', '구글 GDN'],
      ['GDN', '구글 GDN'],
      ['당근', '당근마켓'],
      ['카카오', '카카오 모먼트'],
      ['틱톡', '틱톡']
    ];
    for (const [kw, label] of kwList) {
      if (clean.includes(kw) && !channels.includes(label)) channels.push(label);
    }

    // Build basic payment schedule if terms mention 50/50 or 30/40/30
    const paymentSchedule = [];
    if (totalAmount > 0 && startDate) {
      if (/50\s*%.*50\s*%|선금\s*50/.test(clean)) {
        const half = Math.round(totalAmount / 2);
        paymentSchedule.push({ label: '1차 선금 (50%)', dueDate: startDate, amount: half });
        paymentSchedule.push({ label: '2차 잔금 (50%)', dueDate: endDate || startDate, amount: totalAmount - half });
      } else if (/40\s*%.*30\s*%.*30\s*%|계약금\s*40/.test(clean)) {
        const p1 = Math.round(totalAmount * 0.4);
        const p2 = Math.round(totalAmount * 0.3);
        paymentSchedule.push({ label: '1차 계약금 (40%)', dueDate: startDate, amount: p1 });
        paymentSchedule.push({ label: '2차 중도금 (30%)', dueDate: midDate(startDate, endDate), amount: p2 });
        paymentSchedule.push({ label: '3차 잔금 (30%)', dueDate: endDate || startDate, amount: totalAmount - p1 - p2 });
      } else {
        paymentSchedule.push({ label: '일시 수금 (100%)', dueDate: startDate, amount: totalAmount });
      }
    }

    const isCard = /카드|신용카드|법인카드/.test(clean);
    const isTax = /세금계산서|계산서|계좌이체|현금/.test(clean);
    const paymentMethod = isCard ? '카드 결제' : (isTax ? '세금계산서' : '세금계산서');
    const instMonthMatch = clean.match(/(\d{1,2})\s*개월\s*할부|할부\s*[:：]?\s*(\d{1,2})\s*개월/);
    const instDayMatch = clean.match(/(?:매월|결제일|납부일)\s*[:：]?\s*(\d{1,2})\s*일/);
    const isInstallment = /할부/.test(clean) || Boolean(instMonthMatch);
    const paymentType = isInstallment ? '할부' : '일시불';
    const installmentMonths = instMonthMatch ? parseInt(instMonthMatch[1] || instMonthMatch[2], 10) : (isInstallment ? 3 : 0);
    const installmentDay = instDayMatch ? parseInt(instDayMatch[1], 10) : 0;

    return {
      contractNumber: contractNoMatch ? contractNoMatch[1].trim() : '',
      title: titleMatch ? titleMatch[1].trim() : '',
      clientCompany: companyMatch ? companyMatch[1].replace(/[)）].*$/, '').trim() : '',
      businessNumber: bizMatch ? bizMatch[1] : '',
      contactName: contactMatch ? contactMatch[1].trim() : '',
      contactPhone: phoneMatch ? phoneMatch[1] : '',
      contactEmail: emailMatch ? emailMatch[1] : '',
      mediaChannels: channels,
      signedDate,
      startDate,
      endDate,
      supplyAmount,
      vatAmount,
      totalAmount,
      paymentTerms: /50\s*%/.test(clean) ? '선금 50% / 잔금 50%' : /40\s*%/.test(clean) ? '계약금 40% / 중도금 30% / 잔금 30%' : '',
      paymentMethod,
      paymentType,
      installmentMonths,
      installmentDay,
      paymentSchedule,
      notes: ''
    };
  }

  function midDate(start, end) {
    if (!start || !end) return start || '';
    const s = new Date(start + 'T00:00:00');
    const e = new Date(end + 'T00:00:00');
    const m = new Date((s.getTime() + e.getTime()) / 2);
    return m.toISOString().slice(0, 10);
  }

  function addDaysIso(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function generateSampleContract() {
    const signedDate = addDaysIso(-1);
    const startDate = addDaysIso(2);
    const endDate = addDaysIso(32);
    const mid = midDate(startDate, endDate);
    const contractNo = 'C-2026-' + String(Math.floor(Math.random() * 900) + 100);

    const canvas = document.createElement('canvas');
    canvas.width = 920;
    canvas.height = 1220;
    const ctx = canvas.getContext('2d');

    // Paper background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle border
    ctx.strokeStyle = '#cbd2e1';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

    ctx.fillStyle = '#15192c';
    ctx.textAlign = 'center';
    ctx.font = 'bold 38px "Malgun Gothic", sans-serif';
    ctx.fillText('디지털 광고 대행 표준 계약서', canvas.width / 2, 128);

    ctx.font = '18px "Malgun Gothic", sans-serif';
    ctx.fillStyle = '#586079';
    ctx.fillText('계약번호: ' + contractNo + '    |    계약일: ' + signedDate, canvas.width / 2, 168);

    ctx.strokeStyle = '#15192c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(76, 194);
    ctx.lineTo(canvas.width - 76, 194);
    ctx.stroke();

    // Helper for table lines
    ctx.textAlign = 'left';
    const rows = [
      ['계약명', '봄 시즌 신제품 통합 퍼포먼스 광고 대행 계약'],
      ['광고주(갑)', '주식회사 블룸라이프'],
      ['사업자등록번호', '412-88-65021'],
      ['담당자 / 연락처', '김서연 마케팅팀장 / 010-4429-8810'],
      ['이메일', 'sy.kim@bloomlife.kr'],
      ['집행 매체', '메타 광고, 인스타그램, 유튜브, 네이버 검색광고'],
      ['광고 집행 기간', startDate + ' ~ ' + endDate + ' (30일간)'],
      ['공급가액', '10,000,000 원'],
      ['부가가치세 (10%)', '1,000,000 원'],
      ['총 계약금액 (VAT포함)', '11,000,000 원'],
      ['결제 조건', '선금 40%(계약시) / 중도금 30%(중간) / 잔금 30%(종료전)']
    ];

    let y = 230;
    const rowH = 56;
    for (const [k, v] of rows) {
      ctx.fillStyle = '#f4f6fb';
      ctx.fillRect(76, y, 220, rowH);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(296, y, canvas.width - 372, rowH);
      ctx.strokeStyle = '#cfd5e4';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(76, y, 220, rowH);
      ctx.strokeRect(296, y, canvas.width - 372, rowH);

      ctx.fillStyle = '#333b52';
      ctx.font = 'bold 18px "Malgun Gothic", sans-serif';
      ctx.fillText(k, 96, y + 35);

      ctx.fillStyle = '#111528';
      ctx.font = k.includes('총 계약금액') ? 'bold 20px "Malgun Gothic", sans-serif' : '18px "Malgun Gothic", sans-serif';
      ctx.fillText(v, 316, y + 35);
      y += rowH;
    }

    // Clauses
    y += 42;
    ctx.fillStyle = '#15192c';
    ctx.font = 'bold 20px "Malgun Gothic", sans-serif';
    ctx.fillText('주요 특약 사항', 76, y);
    y += 34;
    ctx.font = '16px "Malgun Gothic", sans-serif';
    ctx.fillStyle = '#3e465f';
    const clauses = [
      '1. 수금 스케줄:',
      '   · 1차 계약금 (40%): 4,400,000원 (입금기한 ' + startDate + ')',
      '   · 2차 중도금 (30%): 3,300,000원 (입금기한 ' + mid + ')',
      '   · 3차 잔금   (30%): 3,300,000원 (입금기한 ' + endDate + ')',
      '2. 대행사(을)는 광고 집행 종료 7일 전 성과 리포트 및 연장 제안서를 광고주에 전달한다.',
      '3. 소재 제작물은 계약금 입금 확인 후 5영업일 이내 1차 시안을 제출한다.'
    ];
    for (const c of clauses) {
      ctx.fillText(c, 76, y);
      y += 30;
    }

    // Stamp box
    y += 58;
    ctx.font = 'bold 18px "Malgun Gothic", sans-serif';
    ctx.fillStyle = '#15192c';
    ctx.fillText('갑 (광고주): 주식회사 블룸라이프  대표이사 이정훈', 76, y);
    ctx.fillText('을 (대행사): 애드플로우 마케팅      대표이사 김민수', 76, y + 44);

    // Red circular seal stamp
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 46, 56, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(620, y - 6, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(212, 46, 56, 0.85)';
    ctx.font = 'bold 12px "Malgun Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('블룸', 620, y - 9);
    ctx.fillText('인감', 620, y + 8);

    ctx.beginPath();
    ctx.arc(620, y + 38, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillText('애드', 620, y + 35);
    ctx.fillText('플로', 620, y + 52);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/png');
    const extracted = {
      contractNumber: contractNo,
      title: '봄 시즌 신제품 통합 퍼포먼스 광고 대행 계약',
      clientCompany: '주식회사 블룸라이프',
      businessNumber: '412-88-65021',
      contactName: '김서연 마케팅팀장',
      contactPhone: '010-4429-8810',
      contactEmail: 'sy.kim@bloomlife.kr',
      mediaChannels: ['메타 광고', '인스타그램', '유튜브', '네이버 검색광고'],
      signedDate,
      startDate,
      endDate,
      supplyAmount: 10000000,
      vatAmount: 1000000,
      totalAmount: 11000000,
      paymentTerms: '카드 결제 · 3개월 할부 (매월 15일 결제)',
      paymentMethod: '카드 결제',
      paymentType: '할부',
      installmentMonths: 3,
      installmentDay: 15,
      paymentSchedule: [
        { label: '1회차 (1/3개월 할부)', dueDate: addDaysIso(15), amount: 3666667 },
        { label: '2회차 (2/3개월 할부)', dueDate: addDaysIso(45), amount: 3666667 },
        { label: '3회차 (3/3개월 할부)', dueDate: addDaysIso(75), amount: 3666666 }
      ],
      notes: '종료 7일 전 성과 리포트 및 연장 제안서 전달.'
    };
    return { dataUrl, filename: contractNo + '_샘플계약서.png', extracted };
  }

  let tesseractPromise = null;
  function loadTesseract() {
    if (global.Tesseract) return Promise.resolve(global.Tesseract);
    if (tesseractPromise) return tesseractPromise;
    tesseractPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = () => resolve(global.Tesseract);
      s.onerror = () => reject(new Error('Tesseract CDN 연결 실패'));
      document.head.appendChild(s);
    });
    return tesseractPromise;
  }

  function parseKoreanBusinessCardText(text) {
    const rawLines = String(text || '').replace(/\r/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
    const full = rawLines.join('\n');

    const emailMatch = full.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    const webMatch = full.match(/((?:https?:\/\/)?(?:www\.)?[a-zA-Z0-9-]+\.(?:co\.kr|kr|com|net|org|io|biz|me)(?:\/[^\s]*)?)/i);
    const mobileMatch = full.match(/(01[016789][\s.-]?\d{3,4}[\s.-]?\d{4})/);

    // Fax line specifically
    let fax = '';
    const faxMatch = full.match(/(?:FAX|F\.?|팩스)\s*[:：.]?\s*(0\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{4})/i);
    if (faxMatch) fax = faxMatch[1].replace(/[\s.]/g, '-');

    // Office / representative phone (excluding mobile & fax)
    let phone = '';
    const telMatch = full.match(/(?:TEL|T\.?|전화|대표번호)\s*[:：.]?\s*(1\d{3}-\d{4}|0\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{4})/i);
    if (telMatch) {
      phone = telMatch[1].replace(/[\s.]/g, '-');
    } else {
      const phones = full.match(/(1\d{3}-\d{4}|0(?:2|[3-6][1-5]|70|50\d?)[\s.-]?\d{3,4}[\s.-]?\d{4})/g) || [];
      for (const p of phones) {
        const norm = p.replace(/[\s.]/g, '-');
        if (norm !== fax && !norm.startsWith('01')) { phone = norm; break; }
      }
    }

    const mobile = mobileMatch ? mobileMatch[1].replace(/[\s.]/g, '-') : '';

    // Address line (contains 시/구/로/길/번지/층/호)
    const addrLine = rawLines.find((l) => /(?:서울|경기|인천|부산|대구|광주|대전|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주).*(?:시|군|구|로|길|동|읍|면)/.test(l) || /(?:대로|번길|\d+층|\d+호)/.test(l)) || '';

    // Company line (주식회사, (주), 미디어, 재단, 클리닉, 스튜디오, Inc., Co., etc.)
    let company = rawLines.find((l) => /(?:주식회사|\(주\)|㈜|유한회사|재단법인|재단|법인|미디어|마케팅|컴퍼니|스튜디오|에이전시|클리닉|병원|의원|학원|부동산|그룹|엔터|Co\.?,?\s*Ltd|Inc\.?)/i.test(l) && l !== addrLine) || '';

    // Name + Title detection
    let name = '';
    let title = '';
    const titleKw = '(?:대표이사|대표|이사|상무|전무|부사장|사장|회장|본부장|실장|부장|차장|과장|팀장|대리|주임|사원|매니저|디렉터|프로|원장|소장|국장|PD|CEO|CTO|CMO|CFO|Manager|Director)';
    for (const line of rawLines) {
      if (line === addrLine || line === company || /@|www\.|http|TEL|FAX|01\d|02-/i.test(line)) continue;
      const m1 = line.match(new RegExp(`^([가-힣]{2,4})(?:\\s+([가-힣A-Za-z/\\s]*${titleKw}[가-힣A-Za-z/]*))?$`, 'i'));
      const m2 = line.match(new RegExp(`(${titleKw})`, 'i'));
      if (m1 && m1[1]) {
        name = m1[1];
        if (m1[2]) title = m1[2].trim();
        break;
      } else if (m2 && !title) {
        title = line.slice(0, 28).trim();
        const nm = line.replace(m2[0], '').match(/[가-힣]{2,4}/);
        if (nm) name = nm[0];
        if (name) break;
      }
    }

    if (!company) {
      company = rawLines.find((l) => l !== addrLine && !/@|www\.|http|01\d|TEL|FAX/i.test(l) && (!name || !l.includes(name))) || '';
    }

    // Filter out email domain matching website
    let website = '';
    if (webMatch && (!emailMatch || !emailMatch[1].endsWith(webMatch[1]))) {
      website = webMatch[1];
    }

    return {
      company: company.replace(/^\W+|\W+$/g, '').trim(),
      name: name.trim(),
      title: title.trim(),
      mobile,
      phone,
      fax,
      email: emailMatch ? emailMatch[1] : '',
      address: addrLine.trim(),
      website,
      notes: ''
    };
  }

  async function tryBrowserOcr(dataUrl, onProgress) {
    const Tesseract = await loadTesseract();
    const res = await Tesseract.recognize(dataUrl, 'kor+eng', {
      logger: (m) => {
        if (onProgress && m.status === 'recognizing text') {
          onProgress('이미지 문자 인식 중… ' + Math.round((m.progress || 0) * 100) + '%');
        }
      }
    });
    const text = (res && res.data && res.data.text) ? res.data.text : '';
    return { text, parsed: parseKoreanContractText(text) };
  }

  async function tryBusinessCardOcr(dataUrl, onProgress) {
    const Tesseract = await loadTesseract();
    const res = await Tesseract.recognize(dataUrl, 'kor+eng', {
      logger: (m) => {
        if (onProgress && m.status === 'recognizing text') {
          onProgress('명함 문자 인식 중… ' + Math.round((m.progress || 0) * 100) + '%');
        }
      }
    });
    const text = (res && res.data && res.data.text) ? res.data.text : '';
    return { text, parsed: parseKoreanBusinessCardText(text) };
  }

  global.AdFlowOCR = {
    parseKoreanContractText,
    parseKoreanBusinessCardText,
    generateSampleContract,
    tryBrowserOcr,
    tryBusinessCardOcr
  };
})(window);
