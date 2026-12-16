$(function(){

	var gnbHeight = 100;

    $(window).scroll(function(){
		var scrollH = parseInt($(document).scrollTop());

		if(scrollH > gnbHeight){
			if(!$("#hd").hasClass("fixed"))$("#hd").addClass("fixed");
		}else{
			if($("#hd").hasClass("fixed"))$("#hd").removeClass("fixed");
		}
	});
});