import{a as Ce}from"./chunk-YZYB3M2Z.js";import{a as _e,b as Se}from"./chunk-RRX6VJVQ.js";import{c as xe,e as ye}from"./chunk-R3ZJKAHJ.js";import"./chunk-T62UXYBP.js";import"./chunk-M5EO3AGW.js";import{b as be,c as he}from"./chunk-RYCWP2BI.js";import"./chunk-L4SPJDMG.js";import"./chunk-AGDRKUS5.js";import{e as me,h as ue,r as ge}from"./chunk-2YSER5D3.js";import"./chunk-LMPPOU24.js";import{f as fe,g as ve}from"./chunk-Q6HJWAEX.js";import{b as ce}from"./chunk-DHYPCUD3.js";import"./chunk-IZG5I74E.js";import"./chunk-ZQSNGR3C.js";import{U as re,X as pe,Y as de,Z as C}from"./chunk-JGZR6KEW.js";import{a as oe,f as se,g as le}from"./chunk-6KJ24PDB.js";import{A as D,v as F,z as B}from"./chunk-LEURE3GT.js";import"./chunk-GFWIDYAD.js";import{e as ie,g as ae}from"./chunk-TFIMT7EW.js";import"./chunk-QFZIZSOU.js";import{l as te,n as ne,p as w}from"./chunk-BVOE57MU.js";import{$b as y,Ab as x,Cc as A,Gb as W,Lb as S,Nb as v,P as L,Pa as a,Q as R,Qb as q,Qc as Z,Rc as ee,S as V,Sb as P,Tb as N,U as u,Yb as k,ac as s,bb as _,bc as l,cb as O,cc as I,da as j,dc as U,fb as $,gb as Q,gc as Y,hb as b,hc as J,ic as K,ja as M,mc as T,oa as E,ob as h,oc as X,rb as z,sb as H,vc as p,wc as d,xb as c,yb as r,zb as o}from"./chunk-T3FLUCWV.js";import"./chunk-3A7HWXTY.js";var ke=`
    .p-progressbar {
        display: block;
        position: relative;
        overflow: hidden;
        height: dt('progressbar.height');
        background: dt('progressbar.background');
        border-radius: dt('progressbar.border.radius');
    }

    .p-progressbar-value {
        margin: 0;
        background: dt('progressbar.value.background');
    }

    .p-progressbar-label {
        color: dt('progressbar.label.color');
        font-size: dt('progressbar.label.font.size');
        font-weight: dt('progressbar.label.font.weight');
    }

    .p-progressbar-determinate .p-progressbar-value {
        height: 100%;
        width: 0%;
        position: absolute;
        display: none;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        transition: width 1s ease-in-out;
    }

    .p-progressbar-determinate .p-progressbar-label {
        display: inline-flex;
    }

    .p-progressbar-indeterminate .p-progressbar-value::before {
        content: '';
        position: absolute;
        background: inherit;
        inset-block-start: 0;
        inset-inline-start: 0;
        inset-block-end: 0;
        will-change: inset-inline-start, inset-inline-end;
        animation: p-progressbar-indeterminate-anim 2.1s cubic-bezier(0.65, 0.815, 0.735, 0.395) infinite;
    }

    .p-progressbar-indeterminate .p-progressbar-value::after {
        content: '';
        position: absolute;
        background: inherit;
        inset-block-start: 0;
        inset-inline-start: 0;
        inset-block-end: 0;
        will-change: inset-inline-start, inset-inline-end;
        animation: p-progressbar-indeterminate-anim-short 2.1s cubic-bezier(0.165, 0.84, 0.44, 1) infinite;
        animation-delay: 1.15s;
    }

    @keyframes p-progressbar-indeterminate-anim {
        0% {
            inset-inline-start: -35%;
            inset-inline-end: 100%;
        }
        60% {
            inset-inline-start: 100%;
            inset-inline-end: -90%;
        }
        100% {
            inset-inline-start: 100%;
            inset-inline-end: -90%;
        }
    }
    @-webkit-keyframes p-progressbar-indeterminate-anim {
        0% {
            inset-inline-start: -35%;
            inset-inline-end: 100%;
        }
        60% {
            inset-inline-start: 100%;
            inset-inline-end: -90%;
        }
        100% {
            inset-inline-start: 100%;
            inset-inline-end: -90%;
        }
    }

    @keyframes p-progressbar-indeterminate-anim-short {
        0% {
            inset-inline-start: -200%;
            inset-inline-end: 100%;
        }
        60% {
            inset-inline-start: 107%;
            inset-inline-end: -8%;
        }
        100% {
            inset-inline-start: 107%;
            inset-inline-end: -8%;
        }
    }
    @-webkit-keyframes p-progressbar-indeterminate-anim-short {
        0% {
            inset-inline-start: -200%;
            inset-inline-end: 100%;
        }
        60% {
            inset-inline-start: 107%;
            inset-inline-end: -8%;
        }
        100% {
            inset-inline-start: 107%;
            inset-inline-end: -8%;
        }
    }
`;var De=["content"],Me=t=>({$implicit:t});function Ee(t,g){if(t&1&&(r(0,"div"),s(1),o()),t&2){let e=v(2);k("display",e.value!=null&&e.value!==0?"flex":"none"),a(),U("",e.value,"",e.unit)}}function Pe(t,g){t&1&&W(0)}function Ne(t,g){if(t&1&&(r(0,"div",2)(1,"div",2),b(2,Ee,2,4,"div",3)(3,Pe,1,0,"ng-container",4),o()()),t&2){let e=v();y(e.cn(e.cx("value"),e.valueStyleClass)),k("width",e.value+"%")("display","flex")("background",e.color),c("pBind",e.ptm("value")),h("data-p",e.dataP),a(),y(e.cx("label")),c("pBind",e.ptm("label")),h("data-p",e.dataP),a(),c("ngIf",e.showValue&&!e.contentTemplate&&!e._contentTemplate),a(),c("ngTemplateOutlet",e.contentTemplate||e._contentTemplate)("ngTemplateOutletContext",X(17,Me,e.value))}}function Ae(t,g){if(t&1&&x(0,"div",2),t&2){let e=v();y(e.cn(e.cx("value"),e.valueStyleClass)),k("background",e.color),c("pBind",e.ptm("value")),h("data-p",e.dataP)}}var Fe={root:({instance:t})=>["p-progressbar p-component",{"p-progressbar-determinate":t.mode=="determinate","p-progressbar-indeterminate":t.mode=="indeterminate"}],value:"p-progressbar-value",label:"p-progressbar-label"},Ie=(()=>{class t extends re{name="progressbar";style=ke;classes=Fe;static \u0275fac=(()=>{let e;return function(n){return(e||(e=E(t)))(n||t)}})();static \u0275prov=L({token:t,factory:t.\u0275fac})}return t})();var Te=new V("PROGRESSBAR_INSTANCE"),G=(()=>{class t extends de{componentName="ProgressBar";$pcProgressBar=u(Te,{optional:!0,skipSelf:!0})??void 0;bindDirectiveInstance=u(C,{self:!0});value;showValue=!0;styleClass;valueStyleClass;unit="%";mode="determinate";color;contentTemplate;onAfterViewChecked(){this.bindDirectiveInstance.setAttrs(this.ptms(["host","root"]))}_componentStyle=u(Ie);templates;_contentTemplate;onAfterContentInit(){this.templates?.forEach(e=>{e.getType()==="content"?this._contentTemplate=e.template:this._contentTemplate=e.template})}get dataP(){return this.cn({determinate:this.mode==="determinate",indeterminate:this.mode==="indeterminate"})}static \u0275fac=(()=>{let e;return function(n){return(e||(e=E(t)))(n||t)}})();static \u0275cmp=_({type:t,selectors:[["p-progressBar"],["p-progressbar"],["p-progress-bar"]],contentQueries:function(i,n,f){if(i&1&&q(f,De,4)(f,B,4),i&2){let m;P(m=N())&&(n.contentTemplate=m.first),P(m=N())&&(n.templates=m)}},hostAttrs:["role","progressbar"],hostVars:7,hostBindings:function(i,n){i&2&&(h("aria-valuemin",0)("aria-valuenow",n.value)("aria-valuemax",100)("aria-level",n.value+n.unit)("data-p",n.dataP),y(n.cn(n.cx("root"),n.styleClass)))},inputs:{value:[2,"value","value",ee],showValue:[2,"showValue","showValue",Z],styleClass:"styleClass",valueStyleClass:"valueStyleClass",unit:"unit",mode:"mode",color:"color"},features:[T([Ie,{provide:Te,useExisting:t},{provide:pe,useExisting:t}]),$([C]),Q],decls:2,vars:2,consts:[[3,"class","pBind","width","display","background",4,"ngIf"],[3,"class","pBind","background",4,"ngIf"],[3,"pBind"],[3,"display",4,"ngIf"],[4,"ngTemplateOutlet","ngTemplateOutletContext"]],template:function(i,n){i&1&&b(0,Ne,4,19,"div",0)(1,Ae,1,6,"div",1),i&2&&(c("ngIf",n.mode==="determinate"),a(),c("ngIf",n.mode==="indeterminate"))},dependencies:[w,te,ne,D,C],encapsulation:2,changeDetection:0})}return t})(),we=(()=>{class t{static \u0275fac=function(i){return new(i||t)};static \u0275mod=O({type:t});static \u0275inj=R({imports:[G,D,D]})}return t})();function Le(t,g){if(t&1&&(r(0,"div",12)(1,"div",18)(2,"div",19),s(3),p(4,"translate"),o(),r(5,"div",20),s(6),o(),r(7,"div",21),s(8),o()(),r(9,"div",22)(10,"div",19),s(11),p(12,"translate"),o(),r(13,"div",23),s(14),o()()()),t&2){let e=g;a(3),l(d(4,5,"attendance.logs.total")),a(3),l(e.totalCount),a(2),l(e.attendanceDate),a(3),l(d(12,7,"attendance.definition")),a(3),l(e.definitionTitle)}}function Re(t,g){t&1&&(r(0,"tr")(1,"th"),s(2),p(3,"translate"),o(),r(4,"th",24),s(5),p(6,"translate"),o(),r(7,"th",25),s(8),p(9,"translate"),o(),r(10,"th",26),s(11),p(12,"translate"),o()()),t&2&&(a(2),l(d(3,4,"attendance.logs.group")),a(3),l(d(6,6,"attendance.columns.count")),a(3),l(d(9,8,"attendance.columns.share")),a(3),l(d(12,10,"attendance.logs.distribution")))}function Ve(t,g){if(t&1&&(r(0,"tr")(1,"td")(2,"div",27),s(3),o(),r(4,"div",28),s(5),o()(),r(6,"td",29),s(7),o(),r(8,"td",30),s(9),o(),r(10,"td"),x(11,"p-progressbar",31),o()()),t&2){let e=g.$implicit,i=v();a(3),l(i.groupDisplayName(e)),a(2),l(e.groupPublicId??""),a(2),l(e.attendanceCount),a(2),I("",i.groupShare(e),"%"),a(2),c("value",i.groupBarValue(e))("showValue",!1)}}function je(t,g){t&1&&(r(0,"tr")(1,"td",32),s(2),p(3,"translate"),o()()),t&2&&(a(2),I(" ",d(3,1,"attendance.logs.empty")," "))}var wt=(()=>{class t{constructor(){this.service=u(Ce),this.route=u(ie),this.router=u(ae),this.messageSvc=u(F),this.destroyRef=u(j),this.translate=u(se),this.definitionPublicId="",this.groupCounts=M(null),this.loading=M(!1),this.selectedDate=new Date,this.sortedGroups=A(()=>[...this.groupCounts()?.groups??[]].sort((i,n)=>n.attendanceCount!==i.attendanceCount?n.attendanceCount-i.attendanceCount:this.groupDisplayName(i).localeCompare(this.groupDisplayName(n),"ko"))),this.maxGroupCount=A(()=>Math.max(1,...this.sortedGroups().map(e=>e.attendanceCount)))}ngOnInit(){this.definitionPublicId=this.route.snapshot.paramMap.get("id")??"",this.loadGroupCounts()}loadGroupCounts(){let e=this.selectedDateIso();!this.definitionPublicId||!e||(this.loading.set(!0),this.service.getGroupCounts({definitionId:this.definitionPublicId,date:e}).pipe(oe(this.destroyRef)).subscribe({next:i=>{this.groupCounts.set(i),this.loading.set(!1)},error:()=>{this.messageSvc.add({severity:"error",summary:this.translate.instant("attendance.errors.summary"),detail:this.translate.instant("attendance.errors.counts")}),this.groupCounts.set(null),this.loading.set(!1)}}))}clearDate(){this.selectedDate=new Date,this.loadGroupCounts()}groupDisplayName(e){return e.groupName?e.groupDivision?`${e.groupDivision} \xB7 ${e.groupName}`:e.groupName:this.translate.instant("attendance.noGroup")}groupShare(e){let i=this.groupCounts()?.totalCount??0;return i===0?0:Math.round(e.attendanceCount/i*100)}groupBarValue(e){return Math.round(e.attendanceCount/this.maxGroupCount()*100)}goBack(){this.router.navigate(["/attendance"])}selectedDateIso(){if(!this.selectedDate)return null;let e=this.selectedDate.getFullYear(),i=String(this.selectedDate.getMonth()+1).padStart(2,"0"),n=String(this.selectedDate.getDate()).padStart(2,"0");return`${e}-${i}-${n}`}static{this.\u0275fac=function(i){return new(i||t)}}static{this.\u0275cmp=_({type:t,selectors:[["app-attendance-logs"]],features:[T([F])],decls:31,vars:28,consts:[[1,"p-6"],[1,"mb-6","flex","flex-col","gap-4","lg:flex-row","lg:items-start","lg:justify-between"],[1,"flex","items-start","gap-3"],["icon","pi pi-arrow-left","severity","secondary",3,"onClick","text","ariaLabel"],[1,"text-[10px]","font-bold","uppercase","tracking-widest","text-tertiary"],[1,"mt-1","text-[26px]","font-extrabold","tracking-tight","text-primary"],[1,"mt-1","text-[13px]","text-tertiary"],[1,"flex","items-end","gap-3"],[1,"flex","flex-col","gap-1"],["for","attendanceCountsDate",1,"text-[11px]","font-semibold","uppercase","tracking-widest","text-secondary"],["inputId","attendanceCountsDate","dateFormat","yy-mm-dd","styleClass","w-48",3,"ngModelChange","onSelect","ngModel","readonlyInput","placeholder"],["icon","pi pi-refresh","severity","secondary",3,"onClick","outlined","ariaLabel"],[1,"mb-6","grid","grid-cols-1","gap-4","md:grid-cols-3"],[1,"overflow-hidden","rounded-xl","border","border-line-subtle","bg-surface","shadow-sm"],["rowHover","","styleClass","p-datatable-sm",3,"value","loading"],["pTemplate","header"],["pTemplate","body"],["pTemplate","emptymessage"],[1,"rounded-xl","border","border-line-subtle","bg-surface","p-4","shadow-sm"],[1,"text-[9px]","font-bold","uppercase","tracking-widest","text-tertiary"],[1,"mt-1","text-[32px]","font-extrabold","leading-none","tracking-tighter","text-primary"],[1,"mt-2","text-[10px]","text-tertiary"],[1,"rounded-xl","border","border-line-subtle","bg-surface","p-4","shadow-sm","md:col-span-2"],[1,"mt-1","text-[18px]","font-extrabold","tracking-tight","text-primary"],[1,"w-28","text-right"],[1,"w-32","text-right"],[1,"w-56"],[1,"font-semibold","tracking-tight","text-ink-strong"],[1,"text-[11px]","text-tertiary"],[1,"text-right","text-[15px]","font-extrabold","text-primary"],[1,"text-right","text-[12px]","font-semibold","text-secondary"],["styleClass","h-2",3,"value","showValue"],["colspan","4",1,"py-8","text-center","text-ink-muted"]],template:function(i,n){if(i&1&&(r(0,"div",0)(1,"div",1)(2,"div",2)(3,"p-button",3),p(4,"translate"),S("onClick",function(){return n.goBack()}),o(),r(5,"div")(6,"div",4),s(7),p(8,"translate"),o(),r(9,"h1",5),s(10),p(11,"translate"),o(),r(12,"p",6),s(13),p(14,"translate"),o()()(),r(15,"div",7)(16,"div",8)(17,"label",9),s(18),p(19,"translate"),o(),r(20,"p-datepicker",10),p(21,"translate"),K("ngModelChange",function(m){return J(n.selectedDate,m)||(n.selectedDate=m),m}),S("onSelect",function(){return n.loadGroupCounts()}),o()(),r(22,"p-button",11),p(23,"translate"),S("onClick",function(){return n.loadGroupCounts()}),o()()(),z(24,Le,15,9,"div",12),r(25,"div",13)(26,"p-table",14),b(27,Re,13,12,"ng-template",15)(28,Ve,12,6,"ng-template",16)(29,je,4,3,"ng-template",17),o()()(),x(30,"p-toast")),i&2){let f,m;a(3),c("text",!0)("ariaLabel",d(4,14,"attendance.logs.back")),a(4),l(d(8,16,"attendance.logs.eyebrow")),a(3),I(" ",((f=n.groupCounts())==null?null:f.definitionTitle)??d(11,18,"attendance.logs.title")," "),a(3),l(d(14,20,"attendance.logs.subtitle")),a(5),l(d(19,22,"attendance.date")),a(2),Y("ngModel",n.selectedDate),c("readonlyInput",!0)("placeholder",d(21,24,"attendance.logs.datePlaceholder")),a(2),c("outlined",!0)("ariaLabel",d(23,26,"attendance.logs.refresh")),a(2),H((m=n.groupCounts())?24:-1,m),a(2),c("value",n.sortedGroups())("loading",n.loading())}},dependencies:[w,ge,me,ue,ye,xe,B,ve,fe,he,be,we,G,Se,_e,ce,le],encapsulation:2})}}return t})();export{wt as AttendanceLogsComponent};
