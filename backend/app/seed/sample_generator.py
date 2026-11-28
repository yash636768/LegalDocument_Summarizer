from __future__ import annotations

from pathlib import Path
from typing import List, Tuple
from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _build_msa_sections(v2: bool = False) -> List[Tuple[str, List[str]]]:
    sla_phrase = "best efforts" if v2 else "commercially reasonable efforts"
    renewal_days = "thirty (30) days" if v2 else "ninety (90) days"
    cap_months = "twelve (12) months" if v2 else "three (3) months"
    late_rate = "1% per month" if v2 else "24% per annum (2% per month)"
    arb_clause = (
        "14.2 Arbitration. Any dispute arising out of this Agreement shall be referred to a sole arbitrator "
        "mutually appointed by both Parties under the Arbitration and Conciliation Act, 1996. The seat and venue "
        "of arbitration shall be Bengaluru, India, and proceedings shall be conducted in English."
        if v2
        else
        "14.2 Arbitration. Any dispute arising out of this Agreement shall be referred to a sole arbitrator "
        "solely appointed by Vendor under the Arbitration and Conciliation Act, 1996. Proceedings shall be "
        "conducted in English."
    )

    return [
        (
            "PREAMBLE AND RECITALS",
            [
                "MASTER SERVICES AGREEMENT",
                "This Master Services Agreement ('Agreement') is entered into as of January 1, 2026 ('Effective Date'), "
                "by and between Acme Cloud Technologies Pvt. Ltd., a company incorporated under the Companies Act, 2013, "
                "having its registered office at Outer Ring Road, Bengaluru 560103, India (PAN: AAACA1234B, GSTIN: 29AAACA1234B1Z5) ('Vendor'), "
                "and Horizon Enterprise Solutions Pvt. Ltd., having its principal office at Bandra Kurla Complex, Mumbai 400051, India ('Customer').",
                "WHEREAS, Vendor provides an enterprise cloud analytics and workflow automation SaaS platform; and "
                "WHEREAS, Customer desires to subscribe to the Services subject to the terms and conditions set forth herein.",
            ],
        ),
        (
            "ARTICLE 1: DEFINITIONS",
            [
                "1.1 \"Customer Data\" means all electronic data, files, records, and personal data submitted by or on behalf of Customer to the Services.",
                "1.2 \"Confidential Information\" means all non-public business, technical, financial, or security information disclosed by either Party.",
                "1.3 \"Services\" means Vendor's cloud-hosted enterprise software platform described in Schedule A, including updates and documentation.",
                "1.4 \"Business Day\" means any day other than a Saturday, Sunday, or public holiday in Bengaluru, India.",
                "1.5 \"Intellectual Property Rights\" means all patents, copyrights, trade secrets, trademarks, and proprietary rights worldwide.",
            ],
        ),
        (
            "ARTICLE 2: SCOPE OF SERVICES AND LICENSE",
            [
                "2.1 Subscription Grant. Subject to timely payment of Fees under Article 6, Vendor grants Customer a non-exclusive, "
                "non-transferable right to access and use the Services during the Term solely for Customer's internal business operations.",
                "2.2 Restrictions. Customer shall not reverse engineer, decompile, disassemble, or sublicense the Services, "
                "nor use the Services to build a competing product.",
            ],
        ),
        (
            "ARTICLE 3: INTELLECTUAL PROPERTY OWNERSHIP",
            [
                "3.1 Vendor Platform IP. Vendor retains all right, title, and interest in and to the Services and all improvements thereto.",
                "3.2 Customer Data & Feedback. Customer retains ownership of Customer Data. However, Customer grants Vendor a "
                "perpetual, irrevocable, royalty-free license to use aggregated telemetry and Customer feedback to improve Vendor products.",
            ],
        ),
        (
            "ARTICLE 4: SERVICE LEVELS AND SUPPORT",
            [
                "4.1 Availability Target. Vendor shall use " + sla_phrase + " to maintain availability of the Services.",
                "4.2 Support Response. Vendor shall respond to critical production incidents promptly upon receipt of a support ticket "
                "and provide workarounds at Vendor's sole discretion.",
                "4.3 Scheduled Maintenance. Vendor may perform scheduled maintenance from time to time upon email notice to Customer.",
            ],
        ),
        (
            "ARTICLE 5: DATA PRIVACY AND SECURITY",
            [
                "5.1 Security Safeguards. Vendor shall maintain commercially reasonable administrative and technical safeguards "
                "for Customer Data in accordance with applicable laws including the Digital Personal Data Protection Act, 2023.",
                "5.2 Sub-processors. Vendor may engage third-party sub-processors without notice to Customer and shall not be liable "
                "for acts or omissions of infrastructure cloud providers.",
            ],
        ),
        (
            "ARTICLE 6: FEES, PAYMENT TERMS AND TAXES",
            [
                "6.1 Annual Subscription Fees. Customer shall pay Vendor the Total Contract Value of INR 1,20,00,000 per annum "
                "as detailed in the Fee Schedule below.",
                "6.2 Invoicing. All Fees are invoiced annually in advance and are strictly non-refundable. Payment is due within thirty (30) days of invoice date.",
                f"6.3 Late Payment Interest. Overdue amounts shall accrue interest at {late_rate}, and Vendor may immediately suspend Services without notice if payment is overdue by more than 5 days.",
            ],
        ),
        (
            "ARTICLE 7: CONFIDENTIALITY AND RESIDUALS",
            [
                "7.1 Confidentiality Obligations. Each Party shall protect the other Party's Confidential Information using the same degree "
                "of care it uses for its own confidential information, for a period of three (3) years following expiration.",
                "7.2 Residuals. Notwithstanding Section 7.1, Vendor shall be free to use any ideas, concepts, know-how, or techniques "
                "retained in the unaided memory of Vendor personnel who had access to Customer's Confidential Information.",
            ],
        ),
        (
            "ARTICLE 8: INDEMNIFICATION",
            [
                "8.1 Customer Indemnity. Customer shall indemnify, defend, and hold harmless Vendor from and against all claims, damages, "
                "and liabilities arising out of Customer Data or Customer's use of the Services.",
                "8.2(a) Vendor IP Defense. Vendor shall defend Customer against third-party claims alleging that the Services infringe "
                "a valid Indian copyright, subject to Customer's prompt written notice.",
                "8.2(b) Uncapped Customer Indemnity Carve-out. Customer's indemnification obligations under Section 8.1 shall be uncapped "
                "and unlimited, and Customer shall reimburse Vendor's legal fees on an as-incurred basis.",
            ],
        ),
        (
            "ARTICLE 9: LIMITATION OF LIABILITY",
            [
                f"9.1 Liability Cap. EXCEPT FOR CUSTOMER'S INDEMNITY OBLIGATIONS UNDER SECTION 8.1, VENDOR'S AGGREGATE LIABILITY "
                f"ARISING OUT OF THIS AGREEMENT SHALL NOT EXCEED THE FEES PAID BY CUSTOMER IN THE {cap_months.upper()} PRECEDING THE CLAIM.",
                "9.2 Exclusion of Consequential Damages. In no event shall Vendor be liable for any indirect, incidental, special, "
                "or consequential damages, loss of profits, or loss of data, even if advised of the possibility of such damages.",
            ],
        ),
        (
            "ARTICLE 10: WARRANTIES AND DISCLAIMERS",
            [
                "10.1 Mutual Authority. Each Party represents that it has full corporate power and authority to enter into this Agreement.",
                "10.2 Disclaimer. EXCEPT AS EXPRESSLY SET FORTH IN SECTION 10.1, THE SERVICES ARE PROVIDED STRICTLY AS-IS AND VENDOR "
                "DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE.",
            ],
        ),
        (
            "ARTICLE 11: TERM, AUTO-RENEWAL AND TERMINATION",
            [
                f"11.1 Initial Term and Auto-Renewal. This Agreement shall remain in effect for an initial lock-in period of thirty-six (36) months "
                f"until December 31, 2028, and shall automatically renew for successive 12-month periods unless Customer provides written notice "
                f"of non-renewal at least {renewal_days} prior to the end of the then-current Term.",
                "11.2 Termination for Cause. Vendor may terminate this Agreement immediately upon written notice if Customer breaches any provision. "
                "Termination for convenience is permitted solely by Vendor upon 30 days written notice; Customer has no right to terminate for convenience.",
            ],
        ),
        (
            "ARTICLE 12: NON-COMPETE AND EXCLUSIVITY",
            [
                "12.1 Post-Termination Non-Compete. During the Term and for a period of twenty-four (24) months following termination or expiration, "
                "Customer shall not engage, develop, or procure any competing cloud analytics software platform anywhere in India.",
            ],
        ),
        (
            "ARTICLE 13: FORCE MAJEURE AND ASSIGNMENT",
            [
                "13.1 Force Majeure. Vendor shall not be liable for delays caused by Force Majeure events. Customer's payment obligations shall not be excused during a Force Majeure event.",
                "13.2 Assignment. Vendor may assign freely this Agreement to any third party without notice. Customer may not assign without Vendor's prior written consent.",
            ],
        ),
        (
            "ARTICLE 14: GOVERNING LAW AND DISPUTE RESOLUTION",
            [
                "14.1 Governing Law. This Agreement shall be governed by and construed in accordance with the Laws of India.",
                arb_clause,
            ],
        ),
    ]


def generate_sample_msa_pdf(output_path: Path, v2: bool = False) -> Path:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=LETTER,
        rightMargin=0.8 * inch,
        leftMargin=0.8 * inch,
        topMargin=0.8 * inch,
        bottomMargin=0.8 * inch,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "DocTitle",
        parent=styles["Heading1"],
        fontSize=15,
        leading=19,
        spaceAfter=12,
        textColor=colors.HexColor("#0F172A"),
    )
    art_style = ParagraphStyle(
        "ArticleHeading",
        parent=styles["Heading2"],
        fontSize=11.5,
        leading=15,
        spaceBefore=14,
        spaceAfter=6,
        textColor=colors.HexColor("#1E293B"),
    )
    body_style = ParagraphStyle(
        "LegalBody",
        parent=styles["Normal"],
        fontSize=9.8,
        leading=14.2,
        spaceAfter=8,
        textColor=colors.HexColor("#1E293B"),
    )

    story = []
    sections = _build_msa_sections(v2=v2)

    for idx, (art_title, paras) in enumerate(sections):
        if idx == 0:
            story.append(Paragraph(paras[0], title_style))
            for p in paras[1:]:
                story.append(Paragraph(p, body_style))
        else:
            story.append(Paragraph(art_title, art_style))
            for p in paras:
                story.append(Paragraph(p, body_style))

        # Insert Fee Table after Article 6 to ensure multi-page realistic layout & table parsing
        if art_title.startswith("ARTICLE 6"):
            story.append(Spacer(1, 8))
            fee_data = [
                ["Module / Tier", "Quantity", "Unit Price (INR)", "Annual Total (INR)"],
                ["Enterprise Analytics Core", "1 Tenant", "75,00,000", "75,00,000"],
                ["Workflow Automation Seats", "250 Users", "12,000 / user", "30,00,000"],
                ["24x7 Priority Support Add-on", "1 Package", "15,00,000", "15,00,000"],
                ["Total Annual Commitment", "", "", "1,20,00,000"],
            ]
            tbl = Table(fee_data, colWidths=[2.3 * inch, 1.2 * inch, 1.5 * inch, 1.5 * inch])
            tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                        ("FONTSIZE", (0, 0), (-1, -1), 8.8),
                        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#F1F5F9")),
                        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                        ("PADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(tbl)
            story.append(Spacer(1, 10))

        # Add natural page breaks so the document spans ~8 pages
        if idx in (2, 4, 6, 8, 10, 12, 13):
            story.append(PageBreak())

    story.append(Spacer(1, 18))
    story.append(Paragraph("IN WITNESS WHEREOF, the Parties have executed this Agreement as of the Effective Date.", body_style))
    story.append(Spacer(1, 14))
    story.append(Paragraph("For Acme Cloud Technologies Pvt. Ltd. (Vendor): _______________________", body_style))
    story.append(Paragraph("For Horizon Enterprise Solutions Pvt. Ltd. (Customer): _______________________", body_style))

    def _add_page_num(canvas, doc_obj):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#64748B"))
        canvas.drawRightString(LETTER[0] - 0.8 * inch, 0.45 * inch, f"Page {doc_obj.page} of 8")
        canvas.restoreState()

    doc.build(story, onFirstPage=_add_page_num, onLaterPages=_add_page_num)
    return output_path
