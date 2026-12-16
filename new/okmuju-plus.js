// 국가대표스키샵 개선 블록 동작 (PC index.html·휴대폰 mobile.html 공용)
// - 첫 화면 사진: 첫 장을 먼저 받고, 그 뒤에 나머지 장과 아래 슬라이드의 2번째 이후 사진(data-src)을 받는다. 첫 화면 사진은 5초마다 바꿔 보여 준다.
// - 견적 계산: 날짜로 주중·주말을 정하고, 리프트권 시간과 품목별 인원으로 예상 금액을 보여 준다.
// - 예약 신청: 5칸을 확인하고 완료 화면을 보여 준다. 미리보기라 어디에도 전송하지 않는다.
// - PC 하단 예약 바·휴대폰 하단 바에 합계를 보여 준다.
(function () {
	'use strict';

	// 리프트권 요금 [주중, 주말] (26/27시즌 셀프견적 기준)
	var LIFT_PRICES = {
		3: { adult: [46000, 56000], child: [37000, 45000] },
		4: { adult: [53000, 64000], child: [42000, 50000] },
		6: { adult: [61000, 71000], child: [48000, 56000] }
	};
	// 렌탈·강습 요금 [주중, 주말] (셀프견적 단가, 강습은 레벨 1 강사 1명)
	var RENTAL_PRICES = {
		ski: [20000, 20000],
		board: [20000, 20000],
		wear: [20000, 25000],
		premium: [25000, 30000],
		helmet: [15000, 15000],
		guard: [5000, 5000],
		skiLesson: [170000, 170000],
		boardLesson: [170000, 170000]
	};
	var WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
	var DEFAULT_DAY_HINT = '날짜를 고르면 주중·주말 요금이 자동으로 맞춰집니다. 공휴일이면 주말을 눌러 주세요.';
	var DEFAULT_BAR_TEXT = '날짜와 인원을 고르고 예약을 신청하세요.';

	function todayValue() {
		var now = new Date();
		return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
	}

	// 첫 화면 사진: 첫 장을 받은 뒤 data-src로 미뤄 둔 사진(첫 화면 나머지 장, 아래 슬라이드 2번째 이후 사진)을 불러오고, 5초마다 다음 사진으로 넘긴다
	// (다음 사진을 아직 다 받지 못했으면 그 차례는 건너뛰고, 동작 줄이기 설정이면 첫 장에 머문다)
	var heroPhotos = Array.prototype.slice.call(document.querySelectorAll('.plus-top-photos img'));
	function startHeroPhotos() {
		Array.prototype.forEach.call(document.querySelectorAll('img[data-src]'), function (photo) {
			photo.src = photo.getAttribute('data-src');
			photo.removeAttribute('data-src');
		});
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		var current = 0;
		setInterval(function () {
			var next = (current + 1) % heroPhotos.length;
			if (!heroPhotos[next].complete) return;
			heroPhotos[current].classList.remove('is-active');
			heroPhotos[next].classList.add('is-active');
			current = next;
		}, 5000);
	}
	if (heroPhotos.length > 1) {
		if (heroPhotos[0].complete) startHeroPhotos();
		else {
			heroPhotos[0].addEventListener('load', startHeroPhotos);
			heroPhotos[0].addEventListener('error', startHeroPhotos);
		}
	}

	var quoteForm = document.getElementById('plus-quote-form');
	if (!quoteForm) return;

	var dateInput = document.getElementById('plus-date');
	var dayHint = document.getElementById('plus-day-hint');
	var countRows = Array.prototype.slice.call(quoteForm.querySelectorAll('.plus-count'));
	var summaryDay = document.getElementById('plus-summary-day');
	var linesList = document.getElementById('plus-lines');
	var totalText = document.getElementById('plus-total');
	var openBooking = document.getElementById('plus-open-booking');
	var booking = document.getElementById('plus-booking');
	var nameInput = document.getElementById('plus-name');
	var phoneInput = document.getElementById('plus-phone');
	var timeSelect = document.getElementById('plus-time');
	var memoInput = document.getElementById('plus-memo');
	var account = document.getElementById('plus-account');
	var bookingError = document.getElementById('plus-error');
	var done = document.getElementById('plus-done');
	var result = document.getElementById('plus-result');
	// PC 하단 예약 바(PC에만 있음)와 휴대폰 하단 바 가운데 버튼(휴대폰에만 있음)
	var barText = document.getElementById('plus-bar-text');
	var barTotal = document.getElementById('plus-bar-total');
	var barButton = document.getElementById('plus-bar-btn');
	var mobileMain = document.getElementById('plus-mbar-main');

	var state = { weekend: false, total: 0, lines: [] };

	function won(amount) {
		return amount.toLocaleString('ko-KR') + '원';
	}

	function dateParts(value) {
		var parts = value.split('-').map(Number);
		return new Date(parts[0], parts[1] - 1, parts[2]);
	}

	function formatDate(value) {
		var date = dateParts(value);
		return (date.getMonth() + 1) + '월 ' + date.getDate() + '일 (' + WEEKDAY_NAMES[date.getDay()] + ')';
	}

	function checkedValue(form, name) {
		var checked = form.querySelector('input[name="' + name + '"]:checked');
		return checked ? checked.value : '';
	}

	function unitPrice(item, dayIndex, hours) {
		if (item === 'liftAdult') return LIFT_PRICES[hours].adult[dayIndex];
		if (item === 'liftChild') return LIFT_PRICES[hours].child[dayIndex];
		return RENTAL_PRICES[item][dayIndex];
	}

	function render() {
		var weekend = checkedValue(quoteForm, 'day') === 'weekend';
		var dayIndex = weekend ? 1 : 0;
		var hours = Number(checkedValue(quoteForm, 'hours'));
		var total = 0;
		var lines = [];

		countRows.forEach(function (row) {
			var item = row.getAttribute('data-item');
			var count = Number(row.querySelector('output').textContent);
			var price = unitPrice(item, dayIndex, hours);
			row.querySelector('.plus-count-price').textContent = won(price);
			if (count === 0) return;
			lines.push({ name: row.getAttribute('data-name').replace('{h}', hours), count: count, amount: price * count });
			total += price * count;
		});

		linesList.textContent = '';
		lines.forEach(function (line) {
			var item = document.createElement('li');
			var label = document.createElement('span');
			var amount = document.createElement('span');
			label.textContent = line.name + ' × ' + line.count;
			amount.textContent = won(line.amount);
			item.appendChild(label);
			item.appendChild(amount);
			linesList.appendChild(item);
		});
		summaryDay.textContent = (dateInput.value ? formatDate(dateInput.value) + ' · ' : '') + (weekend ? '주말' : '주중') + ' 요금';
		totalText.textContent = total.toLocaleString('ko-KR');
		openBooking.disabled = total === 0;
		state = { weekend: weekend, total: total, lines: lines };

		var composition = lines.map(function (line) { return line.name + ' ' + line.count; }).join(' · ');
		if (barText) {
			barText.textContent = total ? composition : DEFAULT_BAR_TEXT;
			barTotal.textContent = total ? won(total) : '';
			barButton.textContent = total ? '예약 신청' : '예약하기';
		}
		if (mobileMain) mobileMain.textContent = total ? won(total) + ' · 예약 신청' : '예약하기';
	}

	// 날짜를 고르면 주중·주말을 자동으로 맞춘다 (공휴일은 손님이 주말을 직접 누른다)
	dateInput.min = todayValue();
	dateInput.addEventListener('change', function () {
		if (dateInput.value) {
			var day = dateParts(dateInput.value).getDay();
			var weekend = day === 0 || day === 6;
			quoteForm.querySelector('input[name="day"][value="' + (weekend ? 'weekend' : 'weekday') + '"]').checked = true;
			dayHint.textContent = formatDate(dateInput.value) + ' · ' + (weekend ? '주말' : '주중') + ' 요금입니다. 공휴일이면 주말을 눌러 주세요.';
		} else {
			dayHint.textContent = DEFAULT_DAY_HINT;
		}
		render();
	});

	// 인원 더하기·빼기 (0~20명)
	quoteForm.addEventListener('click', function (event) {
		var button = event.target.closest('[data-step]');
		if (!button) return;
		var output = button.parentNode.querySelector('output');
		var next = Number(output.textContent) + Number(button.getAttribute('data-step'));
		output.textContent = Math.min(20, Math.max(0, next));
		render();
	});
	quoteForm.addEventListener('change', render);
	quoteForm.addEventListener('submit', function (event) { event.preventDefault(); });

	// 예약 신청 열기: 견적 버튼, PC 하단 바, 휴대폰 하단 바 (합계가 있을 때만)
	function showBooking() {
		booking.hidden = false;
		done.hidden = true;
		booking.scrollIntoView({ behavior: 'smooth', block: 'start' });
		nameInput.focus({ preventScroll: true });
	}
	openBooking.addEventListener('click', showBooking);
	[barButton, mobileMain].forEach(function (link) {
		if (!link) return;
		link.addEventListener('click', function (event) {
			if (state.total === 0) return;
			event.preventDefault();
			showBooking();
		});
	});

	for (var hour = 8; hour <= 22; hour++) {
		var option = document.createElement('option');
		option.value = option.textContent = String(hour).padStart(2, '0') + ':00';
		timeSelect.appendChild(option);
	}

	phoneInput.addEventListener('input', function () {
		var digits = phoneInput.value.replace(/\D/g, '').slice(0, 11);
		var middleLength = digits.length === 10 ? 3 : 4;
		var parts = [digits.slice(0, 3), digits.slice(3, 3 + middleLength), digits.slice(3 + middleLength)];
		phoneInput.value = parts.filter(Boolean).join('-');
	});

	booking.addEventListener('change', function (event) {
		if (event.target.name === 'pay') account.hidden = event.target.value !== '계좌이체';
	});

	booking.addEventListener('submit', function (event) {
		event.preventDefault();
		var name = nameInput.value.trim();
		var pay = checkedValue(booking, 'pay');
		var problems = [
			[!dateInput.value, '이용 날짜를 골라 주세요.', dateInput],
			[state.total === 0, '견적에서 품목을 하나 이상 골라 주세요.', quoteForm.querySelector('[data-step="1"]')],
			[!name, '예약자명을 적어 주세요.', nameInput],
			[!/^01\d{8,9}$/.test(phoneInput.value.replace(/\D/g, '')), '연락처를 010-0000-0000 형식으로 적어 주세요.', phoneInput],
			[!timeSelect.value, '방문 예정 시간을 골라 주세요.', timeSelect],
			[!pay, '결제 방법을 골라 주세요.', booking.querySelector('input[name="pay"]')]
		].filter(function (problem) { return problem[0]; });
		if (problems.length) {
			bookingError.textContent = problems[0][1];
			problems[0][2].focus();
			return;
		}
		bookingError.textContent = '';

		var rows = [
			['이용일', formatDate(dateInput.value) + ' · ' + (state.weekend ? '주말' : '주중') + ' 요금'],
			['구성', state.lines.map(function (line) { return line.name + ' ' + line.count; }).join(', ')],
			['예상 금액', won(state.total)],
			['예약자', name],
			['연락처', phoneInput.value],
			['방문 시간', timeSelect.value],
			['결제', pay]
		];
		if (memoInput.value.trim()) rows.push(['요청 사항', memoInput.value.trim()]);
		result.textContent = '';
		rows.forEach(function (row) {
			var term = document.createElement('dt');
			var detail = document.createElement('dd');
			term.textContent = row[0];
			detail.textContent = row[1];
			result.appendChild(term);
			result.appendChild(detail);
		});
		booking.hidden = true;
		done.hidden = false;
		done.scrollIntoView({ behavior: 'smooth', block: 'start' });
		done.focus({ preventScroll: true });
	});

	// 휴대폰: 첫 화면이나 예약하기 구역을 보는 동안 오른쪽 빠른 메뉴 아이콘이 버튼을 가리지 않게 잠시 숨긴다
	if (document.body.classList.contains('plus-m') && 'IntersectionObserver' in window) {
		var onScreen = new Set();
		var observer = new IntersectionObserver(function (entries) {
			entries.forEach(function (entry) {
				if (entry.isIntersecting) onScreen.add(entry.target);
				else onScreen.delete(entry.target);
			});
			document.body.classList.toggle('plus-quote-visible', onScreen.size > 0);
		});
		Array.prototype.forEach.call(document.querySelectorAll('.plus-top, #omf'), function (target) {
			observer.observe(target);
		});
	}

	render();
})();

